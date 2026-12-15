import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { tourRequests } from "@/db/schema";
import { busTours, minskDate, catalogVisas, languages, translationQuote, type CatalogSettings } from "./stage-data";
import { checkTotal, fingerprint, idToken, makeReference, promoCapacity, promoQuote, withPersonalCoupon, readCatalog, requestedAgency, StageError, validContact, visitScope } from "./stage-store";
import { tours, getTour, isDate, shortDate, totalPrice } from "./tours";
import { hotelMeals, hotelQuote, hotelRequestSlug, hotelSearchError, hotelSearchSchema, hotels, matchesHotel, validHotelSearch } from "./hotels";
import { flightQuotes, flightRequestDetails, flightSearchSchema, validFlightSearch } from "./flight-quotes";
import { flightEstimate, flightEstimateId } from "./flight-estimate";
import { intercityFlightProgram, matchingFlightPrograms, programOfferPrefix } from "./intercity-program";

const baseInput = {
  source: z.enum(["site","chat"]).default("site"), campaign: z.string().trim().max(160).default(""),
  dialog: z.string().trim().max(1500).default(""),
  idempotencyKey: z.string().uuid(), name: z.string().trim().min(2).max(70),
  contact: z.string().trim().max(120), consent: z.literal(true), agencyId: z.string().uuid().optional(),
};
const adults = z.number().int().min(1).max(6);
const children = z.number().int().min(0).max(4);
const short = z.string().trim().min(1).max(100);
const date = z.string().refine(isDate, "Укажите дату в календаре.");
const promo = z.string().trim().max(30).default("");

const applicationOptions = [
  z.object({ service: z.literal("tour"), offer: short, expectedDate:date.optional(), expectedTotal:z.number().int().optional(), adults, children, promo }),
  z.object({ service: z.literal("bus"), offer: short, expectedDate:date.optional(), expectedTotal:z.number().int().optional(), adults, children, promo }),
  hotelSearchSchema.extend({ service: z.literal("hotel"), offer: short, expectedTotal: z.number().int().min(0), promo }),
  z.object({ service: z.literal("visa"), offer: short, promo }),
  z.object({ service: z.literal("translation"), from: z.string(), to: z.string(), items: z.record(z.string(), z.number().int().min(0).max(20)), rush: z.boolean(), certified: z.boolean(), promo }),
  z.object({ service: z.literal("custom"), journey: z.enum(["tour", "excursion"]), place: short, from: date, to: date, adults, children, budget: z.number().int().min(0).max(100000), notes: z.string().trim().max(500), promo }),
  z.object({ service: z.literal("feedback"), message: z.string().trim().min(8).max(500), promo }),
  flightSearchSchema.extend({ service: z.literal("flight"), offer: z.string().max(100).default(""), expectedTotal: z.number().min(0).optional(), promo }),
] as const;

const applicationQuote = z.discriminatedUnion("service", [...applicationOptions]);
type ApplicationQuote = z.infer<typeof applicationQuote>;

function checkOffer(input:{expectedDate?:string;expectedTotal?:number}, date:string,total:number) {
  if(date<minskDate() || (input.expectedDate && date!==input.expectedDate) || (input.expectedTotal!==undefined && total!==input.expectedTotal))
    throw new StageError("Стоимость или дата изменились. Обновите страницу и проверьте условия.",409);
}

async function offerDetails(data: ApplicationQuote, catalog: CatalogSettings) {
  switch (data.service) {
    case "tour": {
      const tour = getTour(data.offer,catalog.packages ?? tours);
      if (!tour) throw new StageError("Выбранный тур больше не доступен.", 404);
      checkOffer(data,tour.departure,totalPrice(tour,data.adults,data.children));
      return { slug: tour.slug, name: tour.name, destination: tour.place, date: tour.departure, nights: tour.nights, adults: data.adults, children: data.children, price: totalPrice(tour, data.adults, data.children), details: "" };
    }
    case "bus": {
      const offer = (catalog.busTrips ?? busTours).find((item) => item.slug === data.offer);
      if (!offer) throw new StageError("Маршрут не найден.", 404);
      checkOffer(data,offer.date,offer.price*(data.adults+data.children));
      return { slug: offer.slug, name: offer.name, destination: offer.route, date: offer.date, nights: offer.days - 1, adults: data.adults, children: data.children, price: offer.price * (data.adults + data.children), details: "" };
    }
    case "hotel": {
      if (!validHotelSearch(data)) throw new StageError(hotelSearchError);
      const hotel = (catalog.properties ?? hotels).find((item) => item.slug === data.offer);
      if (hotel ? !matchesHotel(hotel, data) : data.offer !== hotelRequestSlug || !data.place) {
        throw new StageError("Уточните направление или выберите отель заново.");
      }
      const quote = hotelQuote(data, hotel ? catalog.hotelPrices?.[hotel.slug] ?? hotel.price : 0);
      if (quote.total !== data.expectedTotal) throw new StageError("Предварительная стоимость изменилась. Откройте расчёт заново.", 409);
      const meals = hotel ? hotelMeals[hotel.meal] : data.meal === "any" ? "Любое питание" : hotelMeals[data.meal];
      const details = `Выезд ${shortDate(data.checkOut)}. Номеров ${quote.rooms}. ${meals}.`;
      return { slug: hotel?.slug ?? "hotel-request", name: hotel?.name ?? "Подбор отеля", destination: hotel ? `${hotel.city}, ${hotel.country}` : data.place,
        date: data.checkIn, nights: quote.nights, adults: data.adults, children: data.children, price: quote.total, details };
    }
    case "visa": {
      const option = catalogVisas(catalog).find(({ id }) => id === data.offer);
      if (!option) throw new StageError("Выберите страну и вид визы.");
      return { slug: option.id, name: "Визовая консультация", destination: option.country, date: "", nights: 0, adults: 1, children: 0, price: option.price, details: option.type };
    }
    case "translation": {
      if (data.from === data.to || !languages.includes(data.from) || !languages.includes(data.to)) throw new StageError("Выберите разные исходный и целевой языки.");
      const items = translationQuote(data.items, data.rush, data.certified, catalog);
      if (!items.length) throw new StageError("Укажите количество хотя бы для одного документа.");
      const list = items.map(({ name, quantity, total }) => `${name} × ${quantity} — ${total} BYN`).join(", ");
      return { slug: "translation", name: "Перевод документов", destination: `${data.from} → ${data.to}`, date: "", nights: 0, adults: 1, children: 0, price: items.reduce((sum, item) => sum + item.total, 0), details: `${list}. ${data.rush ? "Срочно." : "Стандартный срок."}${data.certified ? " С заверением." : ""}` };
    }
    case "custom": {
      if (data.to < data.from) throw new StageError("Дата окончания должна быть позже даты начала или совпадать с ней.");
      return { slug: data.journey === "tour" ? "custom" : "custom-excursion", name: data.journey === "tour" ? "Индивидуальный тур" : "Индивидуальная экскурсия", destination: data.place, date: data.from, nights: 0, adults: data.adults, children: data.children, price: 0, details: `Период до ${data.to}. ${data.budget ? `Бюджет ${data.budget} BYN. ` : ""}${data.notes}` };
    }
    case "feedback": return { slug: "feedback", name: "Обращение в VIP TOURS", destination: "", date: "", nights: 0, adults: 1, children: 0, price: 0, details: data.message };
    case "flight": {
      if (!validFlightSearch(data)) throw new StageError("Проверьте маршрут и даты вылета.");
      const markup = catalog.flightMarkup ?? 15;
      if (data.offer === flightEstimateId) {
        const estimate = flightEstimate(data, markup);
        if (estimate.total !== data.expectedTotal) throw new StageError("Расчётная цена изменилась. Повторите поиск.", 409);
        const details = `${flightRequestDetails(data, undefined)}. Расчётный бюджет со сбором ${markup}%. ${estimate.basis}`;
        return { slug: flightEstimateId, name: "Подбор авиабилетов", destination: `${data.from} → ${data.to}`, date: data.date, nights: 0, adults: data.passengers, children: 0, price: estimate.total, details };
      }
      if (data.offer.startsWith(programOfferPrefix)) {
        const program = matchingFlightPrograms(await intercityFlightProgram(), data).find((item) => item.id === data.offer);
        if (!program) throw new StageError("Полётная программа обновилась. Повторите поиск или оставьте заявку на подбор.", 409);
        return { slug: program.id, name: "Подбор авиабилетов", destination: `${program.from} → ${program.to}`, date: data.date, nights: 0, adults: data.passengers, children: 0, price: 0, details: `Полётная программа ИНТЕРСИТИ · ${program.carrier} · ${program.period}. ${flightRequestDetails(data, undefined)}` };
      }
      const quote = data.offer ? flightQuotes(data, markup).find((item) => item.id === data.offer) : undefined;
      if (data.offer && (!quote || quote.total !== data.expectedTotal)) throw new StageError("Предварительная цена изменилась. Обновите результаты поиска.", 409);
      return { slug: quote?.id ?? "flight-request", name: "Подбор авиабилетов", destination: `${data.from} → ${data.to}`, date: data.date, nights: 0, adults: data.passengers, children: 0, price: quote?.total ?? 0, details: flightRequestDetails(data, quote) };
    }
  }
}

function normalizedBody(raw: unknown) {
  if (raw && typeof raw === "object" && "tourSlug" in raw && !("service" in raw)) {
    return { ...raw, service: "tour", offer: raw.tourSlug };
  }
  return raw;
}

export async function applicationPrice(raw: unknown) {
  const form = normalizedBody(raw);
  const result = applicationQuote.safeParse(form);
  if (!result.success) throw new StageError("Проверьте параметры услуги.");
  const scope = await visitScope();
  const agentId = form && typeof form === "object" && "agencyId" in form && typeof form.agencyId === "string" ? form.agencyId : undefined;
  const agency = await requestedAgency(scope, agentId);
  const catalog = await readCatalog();
  const offer = await offerDetails(result.data, catalog);
  if (offer.date && offer.date < minskDate()) throw new StageError("Дата поездки уже прошла. Выберите новую дату.");
  const coupon = promoQuote(await withPersonalCoupon(catalog,raw,result.data.promo), result.data.promo, result.data.service, offer.price, agency?.id);
  return { data: result.data, scope, agencyId: agency?.id ?? null, offer, coupon };
}

export async function createApplication(raw: unknown) {
  const base = z.object(baseInput).safeParse(raw);
  if (!base.success) throw new StageError("Укажите имя и подтвердите отправку тестовой заявки.");
  if (!validContact(base.data.contact)) throw new StageError("Укажите корректный телефон или email.");
  const { idempotencyKey, name, contact } = base.data;
  const scope = await visitScope();
  const normalized = normalizedBody(raw);
  const selection = applicationQuote.safeParse(normalized);
  if (!selection.success) throw new StageError("Проверьте параметры услуги.");
  if (selection.data.service === "visa" && contact.includes("@")) throw new StageError("Для визовой консультации укажите телефон.");
  if (selection.data.service === "flight" && contact.includes("@")) throw new StageError("Укажите телефон, чтобы менеджер мог вам позвонить.");
  const agency = await requestedAgency(scope, base.data.agencyId);
  const key = await fingerprint([scope, agency?.id, selection.data, name, contact]);
  const legacyKey = raw && typeof raw === "object" && "tourSlug" in raw && selection.data.service === "tour" && !agency
    ? await fingerprint([selection.data.offer, selection.data.adults, selection.data.children, name, contact]) : undefined;
  const db = getDb();
  const existing = async () => {
    const row = await db.query.tourRequests.findFirst({ where: eq(tourRequests.idempotencyKey, idempotencyKey), columns: { reference: true, statusToken: true, fingerprint: true } });
    if (!row) return null;
    if (row.fingerprint !== key && row.fingerprint !== legacyKey) throw new StageError("Данные предыдущей попытки изменились. Повторите отправку.", 409);
    return { reference: row.reference, statusPath: `/request-status/${row.statusToken}`, created: false };
  };
  const prior = await existing();
  if (prior) return prior;

  const { offer, coupon } = await applicationPrice(raw);
  checkTotal(raw, coupon.total);
  const reference = makeReference("VT");
  const token = idToken();
  const insertion = await db.run(sql`INSERT INTO tour_requests
    (reference, status_token, idempotency_key, fingerprint, tour_slug, tour_name, destination, departure,
      nights, adults, children, total_byn, name, contact, created_at, service, details, scope, agency_id, promo, discount, source, campaign, dialog)
    SELECT ${reference}, ${token}, ${idempotencyKey}, ${key}, ${offer.slug}, ${offer.name}, ${offer.destination}, ${offer.date},
      ${offer.nights}, ${offer.adults}, ${offer.children}, ${coupon.total}, ${name}, ${contact}, ${new Date().toISOString()},
      ${selection.data.service}, ${offer.details}, ${scope}, ${agency?.id ?? null}, ${coupon.code || null}, ${coupon.discount},
      ${agency ? "agency" : base.data.source}, ${base.data.campaign}, ${base.data.source === "chat" ? base.data.dialog : ""}
    WHERE ${promoCapacity(coupon.code, coupon.limit)} ON CONFLICT(idempotency_key) DO NOTHING`);
  if (insertion.meta.changes) return { reference, statusPath: `/request-status/${token}`, created: true };
  const repeated = await existing();
  if (repeated) return repeated;
  throw new StageError("Лимит применений промокода исчерпан.", 409);
}
