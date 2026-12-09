import { env } from "cloudflare:workers";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { getDb } from "@/db";
import { agencies, agencyMembers, selections } from "@/db/schema";
import { getTour } from "./tours";
import { audit, idToken, isSiteManager, requestedAgency, requireScope, siteManagersConfigured, StageError, validContact } from "./stage-store";
import { busTours, excursions, flights } from "./stage-data";
import { hotels } from "./hotels";

const registeredAgency = z.object({
  name: z.string().trim().min(2).max(85), unp: z.string().regex(/^\d{9}$/),
  contactName: z.string().trim().min(2).max(70), email: z.string().trim().email().max(120),
  phone: z.string().trim().max(40),
});

export async function listOwnedAgencies(scope: string) {
  return getDb().query.agencies.findMany({ where: eq(agencies.owner, scope), orderBy: desc(agencies.createdAt) });
}

export async function registerAgency(form: FormData) {
  const scope = await requireScope();
  const parsed = registeredAgency.safeParse(Object.fromEntries(form));
  if (!parsed.success || !validContact(parsed.data.phone) || parsed.data.phone.includes("@")) throw new StageError("Проверьте название, УНП, имя, e-mail и телефон.");
  const file = form.get("document");
  if (!(file instanceof File) || !file.size || file.size > 2000000 || !["application/pdf", "text/plain"].includes(file.type)) {
    throw new StageError("Загрузите тестовый договор PDF или TXT размером до 2 МБ.");
  }
  const db = getDb();
  const duplicate = await db.query.agencies.findFirst({ where: and(eq(agencies.owner, scope), eq(agencies.unp, parsed.data.unp)) });
  if (duplicate) throw new StageError("Заявка агентства с этим УНП уже существует.", 409);
  if (!env.BUCKET) throw new StageError("Хранилище документов стенда недоступно.", 503);
  const id = crypto.randomUUID();
  const key = `agreements/${id}`;
  await env.BUCKET.put(key, await file.arrayBuffer(), { httpMetadata: { contentType: file.type } });
  try {
    const inserted = await db.insert(agencies).values({ ...parsed.data, id, owner: scope, status: "pending", document: key, createdAt: new Date().toISOString() }).onConflictDoNothing().returning({ id: agencies.id });
    if (!inserted.length) throw new StageError("Заявка агентства с этим УНП уже существует.", 409);
  } catch (error) {
    await env.BUCKET.delete(key);
    throw error;
  }
  await audit(scope, id, "Регистрация агентства");
}

export async function demoAgency() {
  const scope = await requireScope();
  const db = getDb();
  const existing = await db.query.agencies.findFirst({ where: and(eq(agencies.owner, scope), eq(agencies.unp, "000000000")) });
  if (existing) return existing.id;
  const id = crypto.randomUUID();
  const inserted = await db.insert(agencies).values({
    id, owner: scope, name: "Демо-агентство", unp: "000000000", email: "agency@example.com", phone: "+375 29 000 00 00",
    contactName: "Тестовый агент", status: "approved", createdAt: new Date().toISOString(),
  }).onConflictDoNothing().returning({ id: agencies.id });
  if (inserted.length) return id;
  const prior = await db.query.agencies.findFirst({ where: and(eq(agencies.owner, scope), eq(agencies.unp, "000000000")) });
  if (!prior) throw new StageError("Не удалось открыть демо-агентство.", 409);
  return prior.id;
}

export async function reviewAgency(id: string, status: "approved" | "declined") {
  const user = await getChatGPTUser();
  if (!user) throw new StageError("Войдите в закрытый стенд.", 401);
  const manager = isSiteManager(user.email);
  if (siteManagersConfigured() && !manager) throw new StageError("Проверка доступна сотрудникам VIP TOURS.", 403);
  const changed = await getDb().update(agencies).set({ status }).where(and(eq(agencies.id, id),
    manager ? undefined : eq(agencies.owner, user.userId), eq(agencies.status, "pending"))).returning({ id: agencies.id });
  if (!changed.length) throw new StageError("Заявка уже проверена или недоступна.", 409);
  await audit(user.userId, id, status === "approved" ? "Агентство подтверждено" : "Заявка агентства отклонена");
}

export async function agencyDocument(id: string) {
  const user = await getChatGPTUser();
  if (!user) throw new StageError("Войдите в закрытый стенд.", 401);
  const agency = await getDb().query.agencies.findFirst({ where: and(eq(agencies.id, id),
    isSiteManager(user.email) ? undefined : eq(agencies.owner, user.userId)) });
  if (!agency?.document || !env.BUCKET) throw new StageError("Документ не найден.", 404);
  const file = await env.BUCKET.get(agency.document);
  if (!file) throw new StageError("Документ не найден.", 404);
  return new Response(file.body, { headers: {
    "Content-Type": "application/octet-stream", "Content-Disposition": `attachment; filename="demo-agreement.${file.httpMetadata?.contentType === "application/pdf" ? "pdf" : "txt"}"`,
    "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff",
  } });
}

export function selectionLink(id: string) {
  const [kind, slug] = id.split(":");
  if (kind === "tour") {
    const tour = getTour(slug);
    return tour ? { name: tour.name, path: `/tours/${slug}` } : undefined;
  }
  if (kind === "bus") {
    const tour = busTours.find((item) => item.slug === slug);
    return tour ? { name: tour.name, path: `/bus-tours/${slug}` } : undefined;
  }
  if (kind === "excursion") {
    const tour = excursions.find((item) => item.slug === slug);
    return tour ? { name: tour.name, path: `/excursions/${slug}` } : undefined;
  }
  if (kind === "flight") {
    const flight = flights.find((item) => item.slug === slug);
    return flight ? { name: flight.route, path: `/flights/${slug}` } : undefined;
  }
  if (kind === "hotel") {
    const hotel = hotels.find((item) => item.slug === slug);
    return hotel ? { name: hotel.name, path: `/hotels/${slug}` } : undefined;
  }
}

export async function saveSelection(agencyId: string, title: string, offerIds: string[]) {
  const scope = await requireScope();
  await requestedAgency(scope, agencyId);
  const offers = [...new Set(offerIds)];
  if (offers.length < 1 || offers.length > 12 || offers.some((id) => !selectionLink(id))) throw new StageError("Выберите от одного до двенадцати доступных предложений.");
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
  await getDb().insert(agencyMembers).values({ id, agencyId, email, role: input.role, active: input.active }).onConflictDoUpdate({
    target: agencyMembers.id, set: { role: input.role, active: input.active },
  });
  await audit(scope, agencyId, input.active ? "Доступ сотрудника настроен" : "Доступ сотрудника заблокирован");
}
