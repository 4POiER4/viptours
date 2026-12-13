import { env } from "cloudflare:workers";
import { and, desc, eq, gt, or, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { agencies, agencyInvitations, agencyMembers, selections, siteAccounts } from "@/db/schema";
import { tours, getTour } from "./tours";
import { accountEmail, getSiteUser, hashPassword, newPassword, newToken, requireAdmin, tokenHash, verifyPassword } from "./site-auth";
import { audit, readCatalog, idToken, requestedAgency, requireScope, StageError, validContact } from "./stage-store";
import { busTours, catalogExcursions, flights, type CatalogSettings } from "./stage-data";
import { hotels } from "./hotels";

const registeredAgency = z.object({
  name: z.string().trim().min(2).max(85), unp: z.string().regex(/^\d{9}$/),
  contactName: z.string().trim().min(2).max(70), email: accountEmail,
  phone: z.string().trim().max(40),
});

export async function listOwnedAgencies(scope: string) {
  return getDb().query.agencies.findMany({ where: eq(agencies.owner, scope), orderBy: desc(agencies.createdAt) });
}

export async function registerAgency(form: FormData) {
  const parsed = registeredAgency.safeParse(Object.fromEntries(form));
  if (!parsed.success || !validContact(parsed.data.phone) || parsed.data.phone.includes("@")) throw new StageError("Проверьте название, УНП, имя, e-mail и телефон.");
  if (!form.has("consent")) throw new StageError("Подтвердите согласие на обработку данных заявки.");
  const credentials = newPassword.safeParse(form.get("password"));
  if (!credentials.success || credentials.data !== form.get("confirmPassword")) throw new StageError("Пароль должен содержать от 12 символов. Проверьте повтор пароля.");
  const file = form.get("document");
  const files = [file, ...form.getAll("attachments").filter((extra) => !(extra instanceof File && !extra.size))];
  if (files.length > 4 || files.some((item) => !(item instanceof File) || !item.size || item.size > 2000000 ||
    (item.type !== "application/pdf" && !(env.VIPTOURS_LOCAL_PREVIEW === "1" && item.type === "text/plain")))) {
    throw new StageError("Загрузите договор и до трёх дополнительных документов. Размер каждого PDF — до 2 МБ.");
  }
  const db = getDb();
  const previous = await db.query.siteAccounts.findFirst({ where: eq(siteAccounts.email, parsed.data.email) });
  if (previous && !await verifyPassword(credentials.data, previous.password)) {
    throw new StageError("Для этого email введите пароль существующего кабинета или укажите другой рабочий email.", 409);
  }
  const scope = previous?.id ?? crypto.randomUUID();
  const duplicate = await db.query.agencies.findFirst({ where: and(eq(agencies.owner, scope), eq(agencies.unp, parsed.data.unp)) });
  if (duplicate) throw new StageError("Заявка агентства с этим УНП уже существует.", 409);
  if (!env.BUCKET) throw new StageError("Хранилище документов сейчас недоступно.", 503);
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const keys: string[] = [];
  try {
    for (const [index, attachment] of (files as File[]).entries()) {
      const key = `agreements/${id}/${index}`;
      await env.BUCKET.put(key, await attachment.arrayBuffer(), { httpMetadata: { contentType: attachment.type } });
      keys.push(key);
    }
    const agency = db.insert(agencies).values({ ...parsed.data, id, owner: scope, status: "pending", document: JSON.stringify(keys), createdAt });
    if (previous) await agency;
    else await db.batch([db.insert(siteAccounts).values({
      id: scope, email: parsed.data.email, password: await hashPassword(credentials.data), createdAt,
    }), agency]);
  } catch (error) {
    if (keys.length) await env.BUCKET.delete(keys);
    if (String(error).includes("UNIQUE constraint failed")) throw new StageError("Заявка уже существует. Проверьте email и УНП.", 409);
    throw error;
  }
  await audit(scope, id, "Регистрация агентства");
}

export async function listApprovedAgencies(scope: string) {
  const db = getDb();
  return db.selectDistinct({ id: agencies.id, name: agencies.name }).from(agencies)
    .leftJoin(agencyMembers, and(eq(agencyMembers.agencyId, agencies.id), eq(agencyMembers.accountId, scope), eq(agencyMembers.active, true)))
    .where(and(eq(agencies.status, "approved"), or(eq(agencies.owner, scope), eq(agencyMembers.accountId, scope))))
    .orderBy(agencies.name);
}

export async function reviewAgency(id: string, status: "approved" | "declined") {
  const user = await requireAdmin();
  const changed = await getDb().update(agencies).set({ status }).where(and(eq(agencies.id, id), eq(agencies.status, "pending"))).returning({ id: agencies.id });
  if (!changed.length) throw new StageError("Заявка уже проверена или недоступна.", 409);
  await audit(user.userId, id, status === "approved" ? "Агентство подтверждено" : "Заявка агентства отклонена");
}

export function agencyDocumentKeys(document: string | null) {
  if (!document) return [];
  return document.startsWith("[") ? JSON.parse(document) as string[] : [document];
}

export async function agencyDocument(id: string, index: number) {
  const user = await getSiteUser();
  if (!user) throw new StageError("Войдите в кабинет.", 401);
  const agency = await getDb().query.agencies.findFirst({ where: and(eq(agencies.id, id),
    user.role === "admin" ? undefined : eq(agencies.owner, user.userId)) });
  if (!agency?.document || !env.BUCKET) throw new StageError("Документ не найден.", 404);
  const key = agencyDocumentKeys(agency.document)[index];
  if (!key) throw new StageError("Документ не найден.", 404);
  const file = await env.BUCKET.get(key);
  if (!file) throw new StageError("Документ не найден.", 404);
  return new Response(file.body, { headers: {
    "Content-Type": "application/octet-stream", "Content-Disposition": `attachment; filename="agency-${index === 0 ? "agreement" : `document-${index}`}.${file.httpMetadata?.contentType === "application/pdf" ? "pdf" : "txt"}"`,
    "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff",
  } });
}

export function selectionLink(id: string, catalog:CatalogSettings) {
  const [kind, slug] = id.split(":");
  if (kind === "tour") {
    const tour = getTour(slug,catalog.packages ?? tours);
    return tour ? { name: tour.name, path: `/tours/${slug}` } : undefined;
  }
  if (kind === "bus") {
    const tour = (catalog.busTrips ?? busTours).find((item) => item.slug === slug);
    return tour ? { name: tour.name, path: `/bus-tours/${slug}` } : undefined;
  }
  if (kind === "excursion") {
    const tour = catalogExcursions(catalog).find((item) => item.slug === slug);
    return tour ? { name: tour.name, path: `/excursions/${slug}` } : undefined;
  }
  if (kind === "flight") {
    const flight = flights.find((item) => item.slug === slug);
    return flight ? { name: flight.route+" · "+flight.number, path: `/flights/${slug}?date=2027-06-14` } : undefined;
  }
  if (kind === "hotel") {
    const hotel = (catalog.properties ?? hotels).find((item) => item.slug === slug);
    return hotel ? { name: hotel.name, path: `/hotels/${slug}` } : undefined;
  }
}

export async function saveSelection(agencyId: string, title: string, offerIds: string[]) {
  const scope = await requireScope();
  await requestedAgency(scope, agencyId);
  const catalog = await readCatalog();
  const offers = [...new Set(offerIds)];
  if (offers.length < 1 || offers.length > 12 || offers.some((id) => !selectionLink(id,catalog))) throw new StageError("Выберите от одного до двенадцати доступных предложений.");
  const id = idToken();
  await getDb().insert(selections).values({ id, agencyId, title, offers: JSON.stringify(offers), createdAt: new Date().toISOString() });
  return id;
}

export async function manageMember(agencyId: string, input: { email: string; role: "agent" | "viewer"; active: boolean }) {
  const scope = await requireScope();
  const agency = await getDb().query.agencies.findFirst({ where: and(eq(agencies.id, agencyId), eq(agencies.owner, scope), eq(agencies.status, "approved")) });
  if (!agency) throw new StageError("Настройка сотрудников доступна владельцу агентства.", 403);
  const email = input.email.trim().toLowerCase();
  const id = `${agencyId}:${email}`;
  const db = getDb();
  const member = await db.query.agencyMembers.findFirst({ where: eq(agencyMembers.id, id) });
  if (!member) throw new StageError("Сотрудник не найден.", 404);
  const change = db.update(agencyMembers).set({ role: input.role, active: input.active }).where(eq(agencyMembers.id, id));
  if (input.active) await change;
  else await db.batch([change, db.delete(agencyInvitations).where(eq(agencyInvitations.memberId, id))]);
  await audit(scope, agencyId, input.active ? "Доступ сотрудника настроен" : "Доступ сотрудника заблокирован");
}

export async function inviteMember(agencyId: string, email: string, role: "agent" | "viewer") {
  const scope = await requireScope();
  const db = getDb();
  const agency = await db.query.agencies.findFirst({ where: and(eq(agencies.id, agencyId), eq(agencies.owner, scope), eq(agencies.status, "approved")) });
  if (!agency) throw new StageError("Приглашения доступны владельцу агентства.", 403);
  if ((await getSiteUser())?.email === email) throw new StageError("У владельца уже есть доступ.");
  const id = `${agencyId}:${email}`;
  const token = newToken();
  const member = await db.query.agencyMembers.findFirst({ where: eq(agencyMembers.id, id) });
  if (member?.accountId) throw new StageError("Сотрудник уже подключён. Измените его доступ в списке.", 409);
  const expiresAt = Math.floor(Date.now() / 1000) + 7 * 86400;
  await db.batch([
    db.insert(agencyMembers).values({ id, agencyId, email, role, active: true })
      .onConflictDoUpdate({ target: agencyMembers.id, set: { role, active: true }, setWhere: sql`${agencyMembers.accountId} IS NULL` }),
    db.insert(agencyInvitations).values({ memberId: id, tokenHash: tokenHash(token), expiresAt })
      .onConflictDoUpdate({ target: agencyInvitations.memberId, set: { tokenHash: tokenHash(token), expiresAt } }),
  ]);
  await audit(scope, agencyId, "Создано приглашение сотруднику");
  return `/agents/invite?token=${token}`;
}

export async function acceptInvitation(token: string, email: string, password: string) {
  const db = getDb();
  const hash = tokenHash(token);
  const now = Math.floor(Date.now() / 1000);
  const [invitation] = await db.select({ id: agencyMembers.id }).from(agencyInvitations)
    .innerJoin(agencyMembers, eq(agencyMembers.id, agencyInvitations.memberId))
    .innerJoin(agencies, eq(agencies.id, agencyMembers.agencyId))
    .where(and(eq(agencyInvitations.tokenHash, hash), gt(agencyInvitations.expiresAt, now),
      eq(agencyMembers.email, email), eq(agencyMembers.active, true), eq(agencies.status, "approved"),
      sql`${agencyMembers.accountId} IS NULL`)).limit(1);
  if (!invitation) throw new StageError("Приглашение недействительно или email не совпадает.", 409);
  const account = await db.query.siteAccounts.findFirst({ where: eq(siteAccounts.email, email) });
  if (account && !await verifyPassword(password, account.password)) throw new StageError("Введите пароль существующего кабинета.", 401);
  const accountId = account?.id ?? crypto.randomUUID();
  const stillActive = sql`EXISTS (SELECT 1 FROM site_agency_invitations WHERE member_id=${invitation.id} AND token_hash=${hash} AND expires_at>${now})`;
  const join = db.update(agencyMembers).set({ accountId }).where(and(eq(agencyMembers.id, invitation.id),
    eq(agencyMembers.active, true), sql`${agencyMembers.accountId} IS NULL`, stillActive)).returning({ id: agencyMembers.id });
  const consume = db.delete(agencyInvitations).where(eq(agencyInvitations.tokenHash, hash));
  if (account) {
    const [result] = await db.batch([join, consume]);
    if (!result.length) throw new StageError("Приглашение уже использовано. Запросите новое у владельца агентства.", 409);
    return;
  }
  const passwordHash = await hashPassword(password);
  const createAccount = db.insert(siteAccounts).select(db.select({
    id: sql<string>`${accountId}`.as("id"),
    email: sql<string>`${email}`.as("email"),
    password: sql<string>`${passwordHash}`.as("password"),
    createdAt: sql<string>`${new Date().toISOString()}`.as("created_at"),
  }).from(agencyInvitations).where(and(eq(agencyInvitations.tokenHash, hash), gt(agencyInvitations.expiresAt, now))));
  const [, result] = await db.batch([createAccount, join, consume]);
  if (!result.length) throw new StageError("Приглашение уже использовано. Запросите новое у владельца агентства.", 409);
}

export async function setCommission(id:string, percent:number) {
  const admin = await requireAdmin();
  const updated = await getDb().update(agencies).set({ commission:percent }).where(and(
    eq(agencies.id,id),eq(agencies.status,"approved"))).returning({name:agencies.name});
  if (!updated.length) throw new StageError("Активное агентство не найдено.",404);
  await audit(admin.userId,id,`${updated[0].name} · комиссия ${percent}%`);
}
