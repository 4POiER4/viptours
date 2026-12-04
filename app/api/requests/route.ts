import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { tourRequests } from "@/db/schema";
import { getTour, totalPrice } from "@/lib/tours";

const requestInput = z.object({
  tourSlug: z.string().min(1).max(64),
  idempotencyKey: z.string().uuid(),
  adults: z.number().int().min(1).max(6),
  children: z.number().int().min(0).max(4),
  name: z.string().trim().min(2).max(70),
  contact: z.string().trim().max(120),
  consent: z.literal(true),
});

function reply(body: object, status: number) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

function validContact(contact: string) {
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact)) return true;
  const count = contact.replace(/\D/g, "").length;
  return /^\+?[\d\s()\-]+$/.test(contact) && count >= 9 && count <= 15;
}

export async function POST(request: Request) {
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return reply({ error: "Отправьте заявку из формы на сайте." }, 415);
  }
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return reply({ error: "Откройте форму на сайте." }, 403);

  const parsed = requestInput.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return reply({ error: "Укажите имя и подтвердите отправку тестовой заявки." }, 400);
  const data = parsed.data;
  if (!validContact(data.contact)) return reply({ error: "Укажите корректный телефон или email." }, 400);
  const tour = getTour(data.tourSlug);
  if (!tour) return reply({ error: "Тур не найден. Выберите другое предложение." }, 404);

  const contents = JSON.stringify([tour.slug, data.adults, data.children, data.name, data.contact]);
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(contents));
  const fingerprint = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  const reference = `VT-${crypto.randomUUID().replaceAll("-", "").slice(0, 12).toUpperCase()}`;
  const statusToken = crypto.randomUUID().replaceAll("-", "") + crypto.randomUUID().replaceAll("-", "");
  const db = getDb();
  const inserted = await db.insert(tourRequests).values({
    reference, statusToken, idempotencyKey: data.idempotencyKey, fingerprint,
    tourSlug: tour.slug, tourName: tour.name, destination: tour.place, departure: tour.departure, nights: tour.nights,
    adults: data.adults, children: data.children, totalByn: totalPrice(tour, data.adults, data.children),
    name: data.name, contact: data.contact, createdAt: new Date().toISOString(),
  }).onConflictDoNothing({ target: tourRequests.idempotencyKey }).returning({ reference: tourRequests.reference, statusToken: tourRequests.statusToken });

  if (inserted[0]) return reply({ reference, statusPath: `/request-status/${statusToken}` }, 201);

  const existing = await db.query.tourRequests.findFirst({
    where: eq(tourRequests.idempotencyKey, data.idempotencyKey),
    columns: { reference: true, statusToken: true, fingerprint: true },
  });
  if (!existing || existing.fingerprint !== fingerprint) {
    return reply({ error: "Данные предыдущей попытки изменились. Обновите страницу и повторите отправку." }, 409);
  }
  return reply({ reference: existing.reference, statusPath: `/request-status/${existing.statusToken}` }, 200);
}
