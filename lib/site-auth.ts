import { env } from "cloudflare:workers";
import { createHash, createHmac, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { and, eq, gt, lte, sql } from "drizzle-orm";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db";
import { agencies, agencyMembers, staffAccounts, siteAccounts, siteLoginLimits, siteSessions } from "@/db/schema";
import { StageError } from "./stage-error";

type Role = "admin" | "agent";
export type SiteUser = { userId: string; email: string; role: Role | import("./staff-roles").StaffRole };
export const catalogScope = "viptours-docker";
const sessionSeconds = 8 * 60 * 60;
const sessionName = "viptours_session";
const tokenPattern = /^[a-f0-9]{64}$/;
const limitSeconds = 15 * 60;

export const accountEmail = z.string().trim().email().max(120).transform((email) => email.toLowerCase());
export const newPassword = z.string().min(12).max(128);
export const tokenHash = (value: string) => createHash("sha256").update(value).digest("hex");
export const newToken = () => randomBytes(32).toString("hex");
const nowSeconds = () => Math.floor(Date.now() / 1000);
const local = () => env.VIPTOURS_LOCAL_PREVIEW === "1";

function adminSettings() {
  const email = env.VIPTOURS_ADMIN_EMAIL?.trim().toLowerCase();
  const password = env.VIPTOURS_ADMIN_PASSWORD;
  const totp = env.VIPTOURS_ADMIN_TOTP_SECRET?.replace(/[\s-]/g, "").toUpperCase();
  if (!email || !password || password.length < 12 || (!local() && !totp) || (totp && !/^[A-Z2-7]{32,64}$/.test(totp))) return;
  return { email, password, totp, id: tokenHash(JSON.stringify([email, password, totp])) };
}

export function adminNeedsCode() {
  return Boolean(env.VIPTOURS_ADMIN_TOTP_SECRET) || !local();
}

const scryptOptions = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };

function derivePassword(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 32, scryptOptions, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${(await derivePassword(password, salt)).toString("hex")}`;
}

export async function verifyPassword(password: string, stored?: string) {
  const [salt, hash] = (stored ?? "").split(":");
  const valid = /^[a-f0-9]{32}$/.test(salt) && /^[a-f0-9]{64}$/.test(hash ?? "");
  const actual = await derivePassword(password, valid ? salt : "viptours-login-check");
  return valid && timingSafeEqual(actual, Buffer.from(hash, "hex"));
}

export async function limitAttempt(request: Request, action: string, email?: string) {
  const address = request.headers.get("cf-connecting-ip") ?? "local";
  const db = getDb();
  const now = nowSeconds();
  await db.delete(siteLoginLimits).where(lte(siteLoginLimits.until, now));
  const keys = [`${action}:ip:${tokenHash(address)}`, ...(email ? [`${action}:email:${tokenHash(email)}`] : [])];
  for (const [index, key] of keys.entries()) {
    const [row] = await db.insert(siteLoginLimits).values({ key, hits: 1, until: now + limitSeconds })
      .onConflictDoUpdate({ target: siteLoginLimits.key, set: { hits: sql`${siteLoginLimits.hits} + 1` } })
      .returning({ hits: siteLoginLimits.hits });
    if (row.hits > (index === 0 ? 45 : 10)) throw new StageError(action.startsWith("public-") ? "Слишком много заявок с этого адреса. Повторите попытку через 15 минут." : "Слишком много попыток. Попробуйте через 15 минут.", 429);
  }
}

export async function checkAdminCode(secret: string, code: string) {
  if (!/^\d{6}$/.test(code)) return false;
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const bits = [...secret].map((letter) => alphabet.indexOf(letter).toString(2).padStart(5, "0")).join("");
  const key = Buffer.from((bits.match(/.{8}/g) ?? []).map((byte) => Number.parseInt(byte, 2)));
  const step = Math.floor(nowSeconds() / 30);
  for (const period of [step - 1, step, step + 1]) {
    const counter = Buffer.alloc(8);
    counter.writeBigUInt64BE(BigInt(period));
    const hash = createHmac("sha1", key).update(counter).digest();
    const value = (hash.readUInt32BE(hash.at(-1)! & 15) & 0x7fffffff) % 1000000;
    if (!timingSafeEqual(Buffer.from(String(value).padStart(6, "0")), Buffer.from(code))) continue;
    const result = await getDb().insert(siteLoginLimits).values({
      key: `totp:${period}:${tokenHash(secret)}`, hits: 1, until: (period + 2) * 30,
    }).onConflictDoNothing().returning({ key: siteLoginLimits.key });
    return result.length > 0;
  }
  return false;
}

export async function agentCanSignIn(accountId: string) {
  const db = getDb();
  const owned = await db.query.agencies.findMany({ where: eq(agencies.owner, accountId), columns: { status: true } });
  if (owned.some(({ status }) => status === "approved")) return true;
  const invited = await db.select({ id: agencyMembers.id }).from(agencyMembers).innerJoin(agencies, eq(agencies.id, agencyMembers.agencyId))
    .where(and(eq(agencyMembers.accountId, accountId), eq(agencyMembers.active, true), eq(agencies.status, "approved"))).limit(1);
  if (invited.length) return true;
  if (owned.some(({ status }) => status === "pending")) throw new StageError("Заявка агентства на проверке. После активации вы сможете войти.", 403);
  throw new StageError("Доступ к кабинету агентства закрыт. Обратитесь в VIP TOURS.", 403);
}

export async function signIn(request: Request, role: Role, email: string, password: string, code: string) {
  await limitAttempt(request, `login:${role}`, email);
  if (role === "admin") {
    const admin = adminSettings();
    if (!admin) throw new StageError("Вход администратора ещё не настроен.", 503);
    if (email !== admin.email) {
      const account = await getDb().query.staffAccounts.findFirst({where:eq(staffAccounts.email,email)});
      if (!await verifyPassword(password,account?.password) || !account?.active || !account.totp) throw new StageError("Проверьте логин и пароль.",401);
      if (!await checkAdminCode(account.totp,code)) throw new StageError("Введите код из приложения-аутентификатора.",401);
      return createSession(role,"staff:"+account.id);
    }
    const correct = timingSafeEqual(Buffer.from(tokenHash(admin.password), "hex"), Buffer.from(tokenHash(password), "hex"));
    if (admin.email !== email || !correct) throw new StageError("Проверьте логин и пароль.", 401);
    if (admin.totp && !await checkAdminCode(admin.totp, code)) throw new StageError("Проверьте одноразовый код.", 401);
    return createSession(role, admin.id);
  }
  const account = await getDb().query.siteAccounts.findFirst({ where: eq(siteAccounts.email, email) });
  if (!await verifyPassword(password, account?.password) || !account) throw new StageError("Проверьте рабочий email и пароль.", 401);
  await agentCanSignIn(account.id);
  return createSession(role, account.id);
}

async function createSession(role: Role, accountId: string) {
  const token = newToken();
  const db = getDb();
  const now = nowSeconds();
  await db.delete(siteSessions).where(lte(siteSessions.expiresAt, now));
  await db.insert(siteSessions).values({ tokenHash: tokenHash(token), accountId, role, expiresAt: now + sessionSeconds });
  return sessionCookie(token, sessionSeconds);
}

function sessionCookie(token: string, maxAge: number) {
  return `${sessionName}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${local() ? "" : "; Secure"}`;
}

export async function signOut() {
  const token = (await cookies()).get(sessionName)?.value;
  if (token && tokenPattern.test(token)) await getDb().delete(siteSessions).where(eq(siteSessions.tokenHash, tokenHash(token)));
  return sessionCookie("", 0);
}

export const getSiteUser = cache(async (): Promise<SiteUser | null> => {
  const token = (await cookies()).get(sessionName)?.value;
  if (!token || !tokenPattern.test(token)) return null;
  const db = getDb();
  const session = await db.query.siteSessions.findFirst({
    where: and(eq(siteSessions.tokenHash, tokenHash(token)), gt(siteSessions.expiresAt, nowSeconds())),
  });
  if (!session) return null;
  if (session.role === "admin") {
    const admin = adminSettings();
    if (admin && session.accountId.startsWith("staff:")) {
      const member = await db.query.staffAccounts.findFirst({where:and(eq(staffAccounts.id,session.accountId.slice(6)),eq(staffAccounts.active,true))});
      return member?.totp ? {userId:session.accountId,email:member.email,role:member.role} : null;
    }
    return admin?.id === session.accountId ? { userId: catalogScope, email: admin.email, role: "admin" } : null;
  }
  const account = await db.query.siteAccounts.findFirst({ where: eq(siteAccounts.id, session.accountId), columns: { id: true, email: true } });
  return account ? { userId: account.id, email: account.email, role: "agent" } : null;
});

export function safeReturn(value: string | undefined, role: Role) {
  const fallback = role === "admin" ? "/admin" : "/agents/cabinet";
  if (!value || !value.startsWith("/") || value.startsWith("//") || /[\\\u0000-\u0020]/u.test(value)) return fallback;
  const url = new URL(value, "https://viptours.invalid");
  const path = url.pathname;
  if (role === "agent" && /^\/agents\/(cabinet|orders|selections|finance|team)$/.test(path)) return path + url.search;
  if (role === "admin" && path !== "/admin/login" && (path === "/admin" || path.startsWith("/admin/"))) return path + url.search;
  return fallback;
}

export async function requireRole(role: Role, returnTo: string) {
  const user = await getSiteUser();
  if (user?.role === role) return user;
  if(role==="admin" && user?.role.startsWith("crm_")){
    if(returnTo==="/admin/crm")return user;
    redirect("/admin/crm");
  }
  if (role==="admin" && user && (user.role==="editor" || user.role==="analyst")) {
    const allowed = user.role==="editor" ? ["/admin/content","/admin/agents"] : ["/admin/reports"];
    if (allowed.includes(returnTo.split("?")[0])) return user;
    redirect(allowed[0]);
  }
  redirect(`${role === "admin" ? "/admin/login" : "/agents/login"}?next=${encodeURIComponent(safeReturn(returnTo, role))}`);
}

export async function requireAdmin() {
  const user = await getSiteUser();
  if (user?.role !== "admin") throw new StageError("Для этого действия нужен доступ сотрудника VIP TOURS.", user ? 403 : 401);
  return user;
}

export async function requireEditor() {
  const user=await getSiteUser();
  if (!user || (user.role!=="admin" && user.role!=="editor")) throw new StageError("Нужны права редактора.",user ? 403 : 401);
  return user;
}
