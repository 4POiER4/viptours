import {phoneKey} from "@/crm/products"
import { and, desc, eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { agencies, agencyMembers, auditEvents, settings } from "@/db/schema";
import { catalogScope, getSiteUser } from "./site-auth";
import { activeCouponList, baseCatalog, minskDate, type CatalogSettings } from "./stage-data";
import { StageError } from "./stage-error";

export { StageError } from "./stage-error";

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
  return (await getSiteUser())?.userId ?? "sample";
}

export async function requireScope() {
  const user = await getSiteUser();
  if (user?.role !== "agent") throw new StageError("Войдите в кабинет турагентства.", user ? 403 : 401);
  return user.userId;
}

export async function activeAgency(scope: string, id?: string, write = false) {
  const user = await getSiteUser();
  if (user?.role !== "agent" || user.userId !== scope) return undefined;
  const db = getDb();
  const owned = await db.query.agencies.findFirst({
    where: and(eq(agencies.owner, scope), eq(agencies.status, "approved"), id ? eq(agencies.id, id) : undefined),
    orderBy: desc(agencies.createdAt),
  });
  if (owned) return owned;
  const rows = await db.select({ agency: agencies }).from(agencyMembers).innerJoin(agencies, eq(agencies.id, agencyMembers.agencyId)).where(and(
    eq(agencyMembers.accountId, scope), eq(agencyMembers.active, true), eq(agencies.status, "approved"),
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

export async function readCatalog(scope = catalogScope): Promise<CatalogSettings> {
  const row = await getDb().query.settings.findFirst({ where: eq(settings.key, `catalog:${scope}`) });
  return row ? { ...baseCatalog, ...JSON.parse(row.value) as CatalogSettings } : baseCatalog;
}

export async function flightMarkup() {
  return (await readCatalog()).flightMarkup ?? 15;
}

export function audit(scope: string, entity: string, event: string) {
  return getDb().insert(auditEvents).values({ id: crypto.randomUUID(), scope, entity, event, createdAt: new Date().toISOString() });
}

export function promoCapacity(code: string, limit: number) {
  if (!code) return sql`1`;
  return sql`(
    (SELECT count(*) FROM tour_requests WHERE promo = ${code}) +
    (SELECT count(*) FROM stage_reservations WHERE promo = ${code})
  ) < ${limit}`;
}

export function promoQuote(catalog: CatalogSettings, rawCode: string, service: string, amount: number, agencyId?: string) {
  const code = rawCode.trim().toUpperCase();
  if (!code) return { code: "", discount: 0, total: amount, limit: 0 };
  const coupons = activeCouponList(catalog);
  const coupon = Object.hasOwn(coupons, code) ? coupons[code] : undefined;
  const today = minskDate();
  if (coupon?.paused) throw new StageError("Действие промокода временно приостановлено.");
  if (!coupon?.active) throw new StageError("Промокод не найден или отключён.");
  if (coupon.starts > today || coupon.ends < today) throw new StageError("Промокод сейчас не действует.");
  if ((coupon.audience === "agent" && !agencyId) || (coupon.audience === "public" && agencyId) || (coupon.agencyId && coupon.agencyId !== agencyId)) {
    throw new StageError("Промокод не подходит для вашей категории заказа.");
  }
  if (coupon.services.length && !coupon.services.includes(service)) throw new StageError("Промокод не действует на эту услугу.");
  if (amount < coupon.minimum || amount <= 0) throw new StageError("Цена заказа ниже минимума для этого промокода.");
  const cents = Math.round(amount * 100);
  const discount = Math.min(cents, coupon.mode === "percent" ? Math.round(cents * coupon.value / 100) : coupon.value * 100);
  return { code, discount: discount / 100, total: (cents - discount) / 100, limit: coupon.limit };
}

export async function verifyPromoLimit(promo: ReturnType<typeof promoQuote>) {
  if (!promo.code) return;
  const row = await getDb().get<{ available: number }>(sql`SELECT ${promoCapacity(promo.code, promo.limit)} AS available`);
  if (!row?.available) throw new StageError("Лимит применений промокода исчерпан.", 409);
}

export function checkTotal(input: unknown, total: number) {
  if (input && typeof input === "object" && "acceptedTotal" in input && input.acceptedTotal !== total) {
    throw new StageError("Стоимость или скидка изменилась. Обновите страницу и подтвердите новый итог.", 409);
  }
}

export async function visiblePromos(catalog:CatalogSettings, agencyId?:string) {
  const today = minskDate();
  const available = Object.values(activeCouponList(catalog)).filter(item =>
    item.active && !item.paused && item.starts <= today && item.ends >= today &&
    (item.audience === "all" || item.audience === (agencyId ? "agent" : "public")) &&
    (!item.agencyId || item.agencyId === agencyId));
  if (!available.length) return [];
  const counts = await getDb().all<{promo:string; used:number}>(sql`SELECT promo,count(*) AS used FROM (
    SELECT promo FROM tour_requests WHERE promo IS NOT NULL
    UNION ALL SELECT promo FROM stage_reservations WHERE promo IS NOT NULL
  ) GROUP BY promo`);
  const used = new Map(counts.map(row => [row.promo,row.used]));
  return available.filter(item => (used.get(item.code) ?? 0) < item.limit);
}

// Personal codes are never part of a public catalog or list of promotions.
export async function withPersonalCoupon(catalog:CatalogSettings,raw:unknown,rawCode:string){
 const code=rawCode.trim().toUpperCase()
 if(!code.startsWith("VT-P-"))return catalog
 const row=await getDb().get<{phone:string,email:string,data:string}>(sql`SELECT r.phone,r.email,p.data FROM crm_coupons p JOIN records r ON r.id=p.client WHERE p.code=${code}`)
 const contact=raw&&typeof raw==="object"&&"contact" in raw&&typeof raw.contact==="string"?raw.contact.trim():""
 if(!contact)throw new StageError("Введите контакт получателя перед проверкой купона.")
 if(!row||!(contact.includes("@")?row.email&&row.email===contact.toLowerCase():row.phone&&phoneKey(contact)===row.phone&&validContact(contact)))throw new StageError("Купон не подходит для этого контакта.")
 return {...catalog,coupons:{...catalog.coupons,[code]:JSON.parse(row.data)}}
}
