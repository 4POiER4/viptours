import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { reservations } from "@/db/schema";
import { busTours, excursions, flights, type CatalogSettings } from "./stage-data";
import { audit, fingerprint, idToken, makeReference, promoCapacity, promoQuote, readCatalog, requestedAgency, StageError, validContact, validToken, visitScope } from "./stage-store";
import { getSiteUser, requireAdmin } from "./site-auth";
import { getTour, isDate } from "./tours";

const quoteInput = z.object({
  kind: z.enum(["tour", "bus", "excursion", "flight"]), offer: z.string().max(64),
  date: z.string().refine(isDate), returnDate: z.string().refine(isDate).optional(),
  fare: z.string().max(32).default(""), participants: z.number().int().min(1).max(9),
  agencyId: z.string().uuid().optional(), promo: z.string().max(30).default(""),
});
const orderInput = quoteInput.extend({
  idempotencyKey: z.string().uuid(), contact: z.string().trim().max(120), consent: z.literal(true),
  travelers: z.array(z.string().trim().min(2).max(80)).min(1).max(9),
  acceptedPrice: z.number().int().min(1).max(10000000),
});
type ReservationQuote = z.infer<typeof quoteInput>;
type Booking = typeof reservations.$inferSelect;

function offerDetails(data: ReservationQuote, catalog: CatalogSettings) {
  switch (data.kind) {
    case "tour": {
      const item = getTour(data.offer);
      if (!item || item.departure !== data.date) throw new StageError("Выбранный выезд недоступен.", 404);
      return { name: item.name, route: `${item.city} → ${item.place}`, fare: "Пакетный тур", price: item.price, capacity: 24 };
    }
    case "bus": {
      const item = busTours.find((tour) => tour.slug === data.offer);
      if (!item || item.date !== data.date) throw new StageError("Автобусный выезд недоступен.", 404);
      return { name: item.name, route: item.route, fare: "Автобусный тур", price: item.price, capacity: 28 };
    }
    case "excursion": {
      const item = excursions.find((tour) => tour.slug === data.offer);
      if (!item || !(catalog.excursionDates[item.slug] ?? item.dates).includes(data.date)) throw new StageError("Выберите доступную дату экскурсии.", 404);
      return { name: catalog.excursionTitles?.[item.slug] ?? item.name, route: item.route, fare: item.place, price: catalog.excursionPrices[item.slug] ?? item.price, capacity: catalog.excursionSeats[item.slug] ?? item.seats };
    }
    case "flight": {
      const item = flights.find((flight) => flight.slug === data.offer);
      const fare = item?.fares.find((candidate) => candidate.id === data.fare);
      if (!item || !fare) throw new StageError("Подходящий тариф недоступен.", 404);
      if (data.returnDate && data.returnDate < data.date) throw new StageError("Дата возврата должна быть после вылета.");
      return { name: `Рейс ${item.number}`, route: item.route, fare: `${fare.name} · ${fare.baggage}`, price: fare.price * (data.returnDate ? 2 : 1), capacity: 18 };
    }
  }
}

export async function bookingQuote(raw: unknown) {
  const parsed = quoteInput.safeParse(raw);
  if (!parsed.success) throw new StageError("Проверьте параметры бронирования.");
  const data = parsed.data;
  const scope = await visitScope();
  const agency = await requestedAgency(scope, data.agencyId);
  if ((data.kind === "tour" || data.kind === "bus") && !agency) throw new StageError("Бронирование тура доступно из кабинета агентства.", 403);
  const catalog = await readCatalog();
  const offer = offerDetails(data, catalog);
  const price = offer.price * data.participants;
  return { data, scope, agencyId: agency?.id ?? null, offer, price, coupon: promoQuote(catalog, data.promo, data.kind, price, agency?.id) };
}

export async function remainingSeats(offer: string, departure: string, capacity: number) {
  const row = await getDb().get<{ used: number }>(sql`SELECT coalesce(sum(participants), 0) AS used FROM stage_reservations
    WHERE offer=${offer} AND departure=${departure} AND status NOT IN ('cancelled', 'rejected')`);
  return Math.max(0, capacity - (row?.used ?? 0));
}

export async function createBooking(raw: unknown) {
  const result = orderInput.safeParse(raw);
  if (!result.success) throw new StageError("Проверьте тариф, данные участников и отметку о тестовом бронировании.");
  const data = result.data;
  if (!validContact(data.contact) || data.participants !== data.travelers.length) throw new StageError("Проверьте контакт и имена всех участников.");
  const scope = await visitScope();
  const key = await fingerprint([scope, data]);
  const db = getDb();

  const original = async () => {
    const row = await db.query.reservations.findFirst({ where: eq(reservations.idempotencyKey, data.idempotencyKey) });
    if (!row) return null;
    if (row.fingerprint !== key) throw new StageError("Параметры предыдущей попытки изменились. Повторите бронь.", 409);
    return { statusPath: `/orders/${row.token}`, reference: row.reference, created: false };
  };

  const prior = await original();
  if (prior) return prior;
  const { offer, price, coupon, agencyId } = await bookingQuote(data);
  if (data.acceptedPrice !== price) throw new StageError("Цена изменилась. Обновите карточку и подтвердите актуальную стоимость.", 409);
  const ref = makeReference("BR");
  const token = idToken();
  const now = new Date().toISOString();
  const state = data.kind === "tour" || data.kind === "bus" ? "pending" : "confirmed";
  const payment = data.kind === "flight" ? "unpaid" : "none";
  const inserted = await db.run(sql`INSERT INTO stage_reservations
    (reference, token, idempotency_key, fingerprint, scope, agency_id, kind, offer, name, route, departure, return_date, fare,
      participants, travelers, contact, original_price, price, promo, discount, status, payment, created_at, updated_at)
    SELECT ${ref}, ${token}, ${data.idempotencyKey}, ${key}, ${scope}, ${agencyId}, ${data.kind}, ${data.offer}, ${offer.name}, ${offer.route},
      ${data.date}, ${data.returnDate ?? null}, ${offer.fare}, ${data.participants}, ${JSON.stringify(data.travelers)}, ${data.contact},
      ${price}, ${coupon.total}, ${coupon.code || null}, ${coupon.discount}, ${state}, ${payment}, ${now}, ${now}
    WHERE ${promoCapacity(coupon.code, coupon.limit)} AND ${data.participants} +
      (SELECT coalesce(sum(participants), 0) FROM stage_reservations WHERE scope=${scope} AND offer=${data.offer} AND departure=${data.date}
        AND status NOT IN ('cancelled','rejected')) <= ${offer.capacity}
    ON CONFLICT(idempotency_key) DO NOTHING`);
  if (inserted.meta.changes) return { reference: ref, statusPath: `/orders/${token}`, created: true };
  const repeated = await original();
  if (repeated) return repeated;
  if (await remainingSeats(data.offer, data.date, offer.capacity) < data.participants) throw new StageError("Свободных мест меньше, чем участников.", 409);
  throw new StageError("Лимит применений промокода исчерпан.", 409);
}

export async function visibleBooking(token: string): Promise<Booking | undefined> {
  if (!validToken(token)) return undefined;
  const order = await getDb().query.reservations.findFirst({ where: eq(reservations.token, token) });
  if (!order?.agencyId || (await getSiteUser())?.role === "admin") return order;
  try { await requestedAgency(await visitScope(), order.agencyId, false); }
  catch { return undefined; }
  return order;
}

type OrderChange = Partial<Pick<Booking, "status" | "payment" | "price" | "pendingPrice">>;

function nextState(order: Booking, action: string): OrderChange | undefined {
  const { status, payment, kind } = order;
  const flight = kind === "flight";
  const withSupplier = kind === "tour" || kind === "bus";
  switch (action) {
    case "supplier_confirm": if (withSupplier && status === "pending") return { status: "confirmed" }; break;
    case "supplier_reject": if (withSupplier && status === "pending") return { status: "rejected" }; break;
    case "supplier_price": if (withSupplier && status === "pending") return { status: "price_changed", pendingPrice: order.price + 120 }; break;
    case "confirm_price": if (status === "price_changed" && order.pendingPrice !== null) return { status: "confirmed", price: order.pendingPrice, pendingPrice: null }; break;
    case "pay": if ((flight || order.agencyId) && status === "confirmed" && ["none", "unpaid", "processing", "declined"].includes(payment)) return { payment: "paid" }; break;
    case "delay": if (flight && status === "confirmed" && ["unpaid", "declined"].includes(payment)) return { payment: "processing" }; break;
    case "decline": if (flight && status === "confirmed" && ["unpaid", "processing"].includes(payment)) return { payment: "declined" }; break;
    case "refund": if (status === "confirmed" && payment === "paid") return { payment: "refund_requested" }; break;
    case "refund_confirm": if (payment === "refund_requested") return { payment: "refunded", status: "cancelled" }; break;
    case "cancel": if (["pending", "confirmed", "price_changed"].includes(status) && !["paid", "processing", "refund_requested", "refunded"].includes(payment)) return { status: "cancelled", pendingPrice: null }; break;
    case "request_change": if (withSupplier && status === "confirmed") return { status: "pending" }; break;
  }
}

export async function changeBooking(token: string, action: string) {
  const staffAction = ["supplier_confirm", "supplier_reject", "supplier_price", "pay", "delay", "decline", "refund_confirm"].includes(action);
  if (staffAction) await requireAdmin();
  const order = await visibleBooking(token);
  if (!order) throw new StageError("Бронирование не найдено.", 404);
  if (order.agencyId && (await getSiteUser())?.role !== "admin") await requestedAgency(await visitScope(), order.agencyId);
  const change = nextState(order, action);
  if (!change) {
    if ((action === "pay" && order.payment === "paid") || (action === "refund" && order.payment === "refund_requested") ||
      (action === "refund_confirm" && order.payment === "refunded")) return;
    throw new StageError("Это действие недоступно для текущего статуса. Обновите страницу.", 409);
  }
  const db = getDb();
  const result = await db.update(reservations).set({ ...change, updatedAt: new Date().toISOString() }).where(and(
    eq(reservations.token, token), eq(reservations.status, order.status), eq(reservations.payment, order.payment), eq(reservations.updatedAt, order.updatedAt),
  )).returning({ reference: reservations.reference });
  if (!result.length) throw new StageError("Статус изменился. Обновите страницу.", 409);
  await audit(order.scope, order.reference, action);
}

export async function setPaymentDue(token: string, dueAt: string | null) {
  const user = await requireAdmin();
  if (!validToken(token)) throw new StageError("Бронирование не найдено.", 404);
  const rows = await getDb().update(reservations).set({ dueAt, updatedAt: new Date().toISOString() })
    .where(and(eq(reservations.token, token), eq(reservations.status, "confirmed"))).returning({ reference: reservations.reference });
  if (!rows.length) throw new StageError("Срок оплаты можно установить для подтверждённого заказа.", 409);
  await audit(user.userId, rows[0].reference, "Обновлён срок оплаты");
}

export const bookingLabels: Record<Booking["status"], string> = {
  pending: "Ожидает подтверждения", price_changed: "Нужно согласовать цену", confirmed: "Подтверждена", rejected: "Поставщик отказал", cancelled: "Отменена",
};

export const paymentLabels: Record<Booking["payment"], string> = {
  none: "Расчёт после подтверждения", unpaid: "Ожидает оплаты", processing: "Платёж обрабатывается", declined: "Платёж отклонён",
  paid: "Оплачено", refund_requested: "Возврат запрошен", refunded: "Возвращено",
};
