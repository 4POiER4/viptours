import { env } from "cloudflare:workers";
import { and, desc, eq, or, sql } from "drizzle-orm";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { getDb } from "@/db";
import { agencies, agencyMembers, auditEvents, settings, tourRequests } from "@/db/schema";
import { activeCouponList, baseCatalog, type CatalogSettings } from "./stage-data";

export class StageError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

export function idToken() {
  return crypto.randomUUID().replaceAll("-", "") + crypto.randomUUID().replaceAll("-", "");
}

export function validToken(token: string) {
  return /^[a-f0-9]{64}$/.test(token);
}

export function makeReference(prefix: string) {
  return `${prefix}-${crypto.randomUUID().replaceAll("-", "").slice(0, 12).toUpperCase()}`;
}

export async function fingerprint(values: unknown[]) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(values)));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function validContact(contact: string) {
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact)) return true;
  const count = contact.replace(/\D/g, "").length;
  return /^\+?[\d\s()\-]+$/.test(contact) && count >= 9 && count <= 15;
}

export async function visitScope() {
  return (await getChatGPTUser())?.userId ?? "sample";
}

export async function requireScope() {
  const user = await getChatGPTUser();
  if (!user) throw new StageError("Войдите в закрытый стенд.", 401);
  return user.userId;
}

export async function activeAgency(scope: string, id?: string, write = false) {
  if (scope === "sample") return undefined;
  const db = getDb();
  const owned = await db.query.agencies.findFirst({
    where: and(eq(agencies.owner, scope), eq(agencies.status, "approved"), id ? eq(agencies.id, id) : undefined),
    orderBy: desc(agencies.createdAt),
  });
  if (owned) return owned;
  const user = await getChatGPTUser();
  if (!user || user.userId !== scope) return undefined;
  const rows = await db.select({ agency: agencies }).from(agencyMembers).innerJoin(agencies, eq(agencies.id, agencyMembers.agencyId)).where(and(
    eq(agencyMembers.email, user.email.toLowerCase()), eq(agencyMembers.active, true), eq(agencies.status, "approved"),
    id ? eq(agencies.id, id) : undefined, write ? eq(agencyMembers.role, "agent") : undefined,
  )).limit(1);
  return rows[0]?.agency;
}

export async function requestedAgency(scope: string, agencyId?: string, write = true) {
  if (!agencyId) return undefined;
  const agency = await activeAgency(scope, agencyId, write);
  if (!agency) throw new StageError("Агентство ещё не подтверждено или недоступно.", 403);
  return agency;
}

export async function readCatalog(scope: string): Promise<CatalogSettings> {
  const row = await getDb().query.settings.findFirst({ where: eq(settings.key, `catalog:${scope}`) });
  return row ? { ...baseCatalog, ...JSON.parse(row.value) as CatalogSettings } : baseCatalog;
}

const sharedFlightCatalog = "flight-operations";

function flightManagerEmails() {
  return (env.FLIGHT_MANAGER_EMAILS ?? "").split(",").map((email) => email.trim().toLowerCase()).filter(Boolean);
}

export function isFlightManager(email: string) {
  return flightManagerEmails().includes(email.trim().toLowerCase());
}

function siteManagerEmails() {
  return (env.SITE_MANAGER_EMAILS ?? "").split(",").map((email) => email.trim().toLowerCase()).filter(Boolean);
}

export function isSiteManager(email: string) {
  return siteManagerEmails().includes(email.trim().toLowerCase());
}

export function siteManagersConfigured() {
  return siteManagerEmails().length > 0;
}

export function visibleRequests(scope: string, email: string) {
  if (isSiteManager(email)) return undefined;
  const own = eq(tourRequests.scope, scope);
  return isFlightManager(email) ? or(own, eq(tourRequests.service, "flight")) : own;
}

export async function flightMarkup(scope: string, previewMarkup?: 10 | 15) {
  const configured = flightManagerEmails().length > 0;
  if (!configured && previewMarkup !== undefined) return previewMarkup;
  return (await readCatalog(configured ? sharedFlightCatalog : scope)).flightMarkup ?? 10;
}

export async function setSharedFlightMarkup(markup: 10 | 15, email: string) {
  if (!isFlightManager(email)) return;
  const key = `catalog:${sharedFlightCatalog}`;
  const value = JSON.stringify({ flightMarkup: markup });
  await getDb().insert(settings).values({ key, scope: sharedFlightCatalog, value, updatedAt: new Date().toISOString() })
    .onConflictDoUpdate({ target: settings.key, set: { value, updatedAt: new Date().toISOString() } });
}

export function audit(scope: string, entity: string, event: string) {
  return getDb().insert(auditEvents).values({ id: crypto.randomUUID(), scope, entity, event, createdAt: new Date().toISOString() });
}

export function promoCapacity(scope: string, code: string, limit: number) {
  if (!code) return sql`1`;
  return sql`(
    (SELECT count(*) FROM tour_requests WHERE scope = ${scope} AND promo = ${code}) +
    (SELECT count(*) FROM stage_reservations WHERE scope = ${scope} AND promo = ${code})
  ) < ${limit}`;
}

export function promoQuote(catalog: CatalogSettings, rawCode: string, service: string, amount: number, agencyId?: string) {
  const code = rawCode.trim().toUpperCase();
  if (!code) return { code: "", discount: 0, total: amount, limit: 0 };
  const coupons = activeCouponList(catalog);
  const coupon = Object.hasOwn(coupons, code) ? coupons[code] : undefined;
  const today = new Date().toISOString().slice(0, 10);
  if (!coupon?.active) throw new StageError("Промокод не найден или отключён.");
  if (coupon.starts > today || coupon.ends < today) throw new StageError("Промокод сейчас не действует.");
  if ((coupon.audience === "agent" && !agencyId) || (coupon.audience === "public" && agencyId) || (coupon.agencyId && coupon.agencyId !== agencyId)) {
    throw new StageError("Промокод не подходит для вашей категории заказа.");
  }
  if (coupon.services.length && !coupon.services.includes(service)) throw new StageError("Промокод не действует на эту услугу.");
  if (amount < coupon.minimum || amount <= 0) throw new StageError("Цена заказа ниже минимума для этого промокода.");
  const discount = Math.min(amount, coupon.mode === "percent" ? Math.floor(amount * coupon.value / 100) : coupon.value);
  return { code, discount, total: amount - discount, limit: coupon.limit };
}

export async function verifyPromoLimit(scope: string, promo: ReturnType<typeof promoQuote>) {
  if (!promo.code) return;
  const row = await getDb().get<{ available: number }>(sql`SELECT ${promoCapacity(scope, promo.code, promo.limit)} AS available`);
  if (!row?.available) throw new StageError("Лимит применений промокода исчерпан.", 409);
}
