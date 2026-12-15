export const busTours = [
  { slug: "mir-nesvizh", name: "Мир и Несвиж", country: "Беларусь", city: "Минск", date: "2027-06-19", days: 1, price: 80, photo: "/images/castles.webp", route: "Минск → Мир → Несвиж → Минск", itinerary: ["08:00 — отправление из Минска", "10:00 — Мирский замок", "14:00 — Несвижский дворец", "19:30 — возвращение в Минск"], includes: "Проезд и работа гида. Входные билеты оплачиваются отдельно." },
  { slug: "grodno", name: "Выходные в Гродно", country: "Беларусь", city: "Минск", date: "2027-06-26", days: 2, price: 195, photo: "/images/castles.webp", route: "Минск → Гродно → Минск", itinerary: ["День 1 — выезд, Старый замок, прогулка по городу", "День 2 — Коложская церковь и возвращение"], includes: "Автобус, сопровождение и одна ночь в отеле." },
  { slug: "minsk-from-brest", name: "Минск из Бреста", country: "Беларусь", city: "Брест", date: "2027-06-20", days: 1, price: 95, photo: "/images/minsk.webp", route: "Брест → Минск → Брест", itinerary: ["07:00 — отправление из Бреста", "12:00 — обзорная экскурсия по Минску", "18:00 — обратный выезд"], includes: "Проезд и обзорная экскурсия." },
];

export const excursions = [
  { slug: "minsk-walk", program:"Встреча у ратуши, прогулка по Верхнему городу и набережной Свислочи. Завершим маршрут в Троицком предместье.", name: "Прогулка по Минску", country: "Беларусь", destinations: ["Минск"], route: "Верхний город и Троицкое предместье", place: "Площадь Свободы, у городской ратуши", language: "Русский", time: "11:00 · 3 часа", dates: ["2027-06-14", "2027-06-18", "2027-06-21"], price: 55, seats: 8, photo: "/images/minsk.webp" },
  { slug: "castles-guide", program:"Выезд из Минска, экскурсия по Мирскому замку, перерыв на обед, посещение дворца и парка в Несвиже. Вечером возвращаемся в Минск.", name: "Замки Беларуси", country: "Беларусь", destinations: ["Мир", "Несвиж"], route: "Мирский замок и дворец в Несвиже", place: "Минск, возле центрального автовокзала", language: "Русский", time: "08:30 · 1 день", dates: ["2027-06-14", "2027-06-19", "2027-06-21"], price: 80, seats: 6, photo: "/images/castles.webp" },
];

export const flights = [
  { slug: "msq-ist-101", number: "VT 101", from: "Минск", to: "Стамбул", route: "Минск (MSQ) → Стамбул (IST)", out: "09:15", arrive: "12:35", duration: "3 ч 20 мин", fares: [{ id: "light", name: "Эконом Лайт", baggage: "Ручная кладь 8 кг", price: 405 }, { id: "standard", name: "Эконом Стандарт", baggage: "Ручная кладь 8 кг и багаж 23 кг", price: 470 }] },
  { slug: "msq-ist-215", number: "VT 215", from: "Минск", to: "Стамбул", route: "Минск (MSQ) → Стамбул (IST)", out: "15:25", arrive: "18:45", duration: "3 ч 20 мин", fares: [{ id: "light", name: "Эконом Лайт", baggage: "Ручная кладь 8 кг", price: 429 }, { id: "standard", name: "Эконом Стандарт", baggage: "Ручная кладь 8 кг и багаж 23 кг", price: 495 }] },
  { slug: "msq-tbs-320", number: "VT 320", from: "Минск", to: "Тбилиси", route: "Минск (MSQ) → Тбилиси (TBS)", out: "10:40", arrive: "15:00", duration: "3 ч 20 мин", fares: [{ id: "light", name: "Эконом Лайт", baggage: "Ручная кладь 8 кг", price: 445 }, { id: "standard", name: "Эконом Стандарт", baggage: "Ручная кладь 8 кг и багаж 23 кг", price: 510 }] },
];

export const visaOptions = [
  { id: "italy-tourist", country: "Италия", type: "Туристическая", price: 220 },
  { id: "italy-business", country: "Италия", type: "Деловая", price: 290 },
  { id: "poland-tourist", country: "Польша", type: "Туристическая", price: 185 },
  { id: "china-tourist", country: "Китай", type: "Туристическая", price: 245 },
];

export const documents = [
  { id: "passport", name: "Паспорт", price: 48, unit: "документ" },
  { id: "certificate", name: "Свидетельство", price: 38, unit: "документ" },
  { id: "diploma", name: "Диплом", price: 42, unit: "документ" },
  { id: "reference", name: "Справка", price: 32, unit: "страница" },
  { id: "other", name: "Другой документ", price: 35, unit: "страница" },
];

export const languages = ["Русский", "Белорусский", "Английский", "Итальянский", "Польский", "Немецкий"];

export type VisaOption = (typeof visaOptions)[number];
export type TranslationDocument = (typeof documents)[number];

export type CatalogSettings = Partial<Record<import("./service-catalog").ServiceCatalogSection, import("./service-catalog").ServiceCatalogItem[]>> & {
  packages?:import("./tours").Tour[];
  properties?:import("./hotels").Hotel[];
  busTrips?:(typeof busTours[number] & {capacity?:number})[];
  articles?:{id:string;slug:string;title:string;body:string;published:boolean}[];
  phone?:string;
  email?:string;
  officeHours?:string;
  chatDelay?: number;
  reviews?: {id:string;author:string;message:string}[];
  excursionList?: typeof excursions;
  banner: string;
  about: string;
  contacts: string;
  visaPrices: Record<string, number>;
  translationPrices: Record<string, number>;
  hotelPrices?: Record<string, number>;
  excursionPrices: Record<string, number>;
  excursionSeats: Record<string, number>;
  excursionDates: Record<string, string[]>;
  excursionTitles?: Record<string, string>;
  flightMarkup?: 10 | 15;
  coupons?: Record<string, Coupon>;
  visaOptions?: VisaOption[];
  translationDocuments?: TranslationDocument[];
};

export const baseCatalog: CatalogSettings = {
  banner: "", about: "VIP TOURS Travel — туры, экскурсии и индивидуальные поездки из Беларуси.",
  contacts: "Минск, ул. Короля, 4, офис 6",
  phone:"+375 29 607 20 13", email:"office@vip365.by",
  officeHours:"Пн–пт 09:00–18:00 · Сб–вс 10:00–17:00",
  visaPrices: {}, translationPrices: {}, excursionPrices: {}, excursionSeats: {}, excursionDates: {},
  flightMarkup: 15,
};

export type Coupon = {
  code: string;
  active: boolean;
  paused?: boolean;
  audience: "all" | "public" | "agent";
  agencyId: string;
  mode: "percent" | "fixed";
  value: number;
  minimum: number;
  starts: string;
  ends: string;
  limit: number;
  services: string[];
};

export const testCoupon: Coupon = {
  code: "VIPTEST", active: true, audience: "all", agencyId: "", mode: "percent", value: 5, minimum: 100,
  starts: "2026-01-01", ends: "2028-12-31", limit: 50, services: [],
};

export function activeCouponList(catalog: CatalogSettings) {
  return { [testCoupon.code]: testCoupon, ...catalog.coupons };
}

export const serviceLabels: Record<string, string> = {
  tour: "Пакетный тур", bus: "Автобусный тур", excursion: "Экскурсия", flight: "Авиабилет", hotel: "Отель",
  visa: "Визовая консультация", translation: "Перевод документов", custom: "Индивидуальный маршрут", feedback: "Обращение",
};

export const requestStatusLabels = {
  received: "Заявка принята",
  in_progress: "В работе",
  closed: "Закрыта",
};

export function catalogVisas(catalog: CatalogSettings) {
  return catalog.visaOptions ?? visaOptions.map((item) => ({ ...item, price: catalog.visaPrices[item.id] ?? item.price }));
}

export function catalogDocuments(catalog: CatalogSettings) {
  return catalog.translationDocuments ?? documents.map((item) => ({ ...item, price: catalog.translationPrices[item.id] ?? item.price }));
}

export function translationQuote(items: Record<string, number>, rush: boolean, certified: boolean, catalog: CatalogSettings) {
  return catalogDocuments(catalog).filter(({ id }) => items[id] > 0).map((document) => {
    const quantity = items[document.id];
    const price = document.price + (certified ? 15 : 0) + (rush ? 12 : 0);
    return { ...document, quantity, price, total: quantity * price };
  });
}

export function minskDate(offset=0) {
  return new Date(Date.now() + 3 * 3600000 + offset*86400000).toISOString().slice(0, 10);
}

export function catalogExcursions(catalog:CatalogSettings) {
  return catalog.excursionList ?? excursions.map(item => ({
    ...item, name:catalog.excursionTitles?.[item.slug] ?? item.name,
    price:catalog.excursionPrices[item.slug] ?? item.price,
    dates:catalog.excursionDates[item.slug] ?? item.dates,
    seats:catalog.excursionSeats[item.slug] ?? item.seats,
  }));
}
export const excursionPhotos = {
  "/images/minsk.webp":"Минск", "/images/castles.webp":"Замки", "/images/mountains.webp":"Горы",
  "/images/antalya.webp":"Анталья", "/images/side.webp":"Сиде", "/images/resort.webp":"Курорт",
};
