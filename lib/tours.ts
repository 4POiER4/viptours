import {minskDate} from "./stage-data";
import { uniqueLocations } from "./locations";

export const formats = [
  { value: "sea", label: "На море", country: "turkey", nights: [7, 10] },
  { value: "city", label: "По городам", country: "belarus", nights: [1, 4] },
  { value: "weekend", label: "На выходных", country: "belarus", nights: [0, 3] },
  { value: "any", label: "Пока не решил", country: "any", nights: [0, 14] },
] as const;

export const countries = [
  { value: "any", label: "Любая страна" },
  { value: "turkey", label: "Турция" },
  { value: "belarus", label: "Беларусь" },
  { value: "georgia", label: "Грузия" },
] as const;

export const cities = ["Минск", "Брест", "Гродно"] as const;

export type Criteria = {
  format: (typeof formats)[number]["value"];
  country: string;
  city: string;
  destination: string;
  from: string;
  to: string;
  minNights: number;
  maxNights: number;
  adults: number;
  children: number;
  budget: number;
  hotel: string;
  meals: string;
  minRating: number;
};

export const defaultCriteria: Criteria = {
  format: "sea", country: "turkey", city: "Минск", destination: "", from: "2027-06-14", to: "2027-06-21",
  minNights: 7, maxNights: 10, adults: 2, children: 0, budget: 5000, hotel: "", meals: "", minRating: 0,
};

export type Tour = {
  capacity?: number;
  slug: string;
  name: string;
  place: string;
  country: Exclude<Criteria["country"], "any">;
  city: Criteria["city"];
  destinations: string[];
  format: Exclude<Criteria["format"], "any">;
  departure: string;
  nights: number;
  price: number;
  childPrice: number;
  image: string;
  imageAlt: string;
  tag: string;
  summary: string;
  included: string[];
  hotel?: string;
  meals?: string;
  rating?: number;
};

export const tours: Tour[] = [
  {
    slug: "antalya-sea", name: "Неделя в Анталье", place: "Анталья, Турция", country: "turkey", city: "Минск", destinations: ["Анталья"],
    format: "sea", departure: "2027-06-14", nights: 7, price: 1620, childPrice: 920,
    image: "/images/antalya.webp", imageAlt: "Песчаный пляж у бирюзового моря",
    tag: "Всё включено", hotel: "Демо отель Antalya Beach", meals: "all", rating: 4.4, summary: "Пляжный отдых с прямым перелётом из Минска, отелем у моря и свободным временем для прогулок по городу.",
    included: ["Перелёт из Минска и обратно", "7 ночей в отеле 4 звезды", "Питание «всё включено»", "Групповой трансфер"],
  },
  {
    slug: "side-family", name: "Отдых в Сиде", place: "Сиде, Турция", country: "turkey", city: "Минск", destinations: ["Сиде"],
    format: "sea", departure: "2027-06-17", nights: 8, price: 1890, childPrice: 1030,
    image: "/images/side.webp", imageAlt: "Морской берег на закате", tag: "Семейный отдых", hotel: "Демо отель Side Family", meals: "half", rating: 4.5,
    summary: "Восемь ночей на побережье. Можно провести день на пляже или съездить в исторический центр Сиде.",
    included: ["Перелёт из Минска и обратно", "8 ночей в отеле", "Завтраки и ужины", "Групповой трансфер"],
  },
  {
    slug: "kemer-coast", name: "Море и горы Кемера", place: "Кемер, Турция", country: "turkey", city: "Минск", destinations: ["Кемер"],
    format: "sea", departure: "2027-06-20", nights: 7, price: 1780, childPrice: 980,
    image: "/images/resort.webp", imageAlt: "Зона отдыха у бассейна", tag: "Отель с бассейном", hotel: "Демо отель Kemer Coast", meals: "breakfast", rating: 4.2,
    summary: "Неделя между морем и горами. Достаточно времени для отдыха у воды и прогулок по окрестностям.",
    included: ["Перелёт из Минска и обратно", "7 ночей в отеле", "Завтраки", "Групповой трансфер"],
  },
  {
    slug: "mir-nesvizh", name: "Мир и Несвиж", place: "Мир и Несвиж, Беларусь", country: "belarus", city: "Минск", destinations: ["Мир", "Несвиж"],
    format: "weekend", departure: "2027-06-19", nights: 0, price: 80, childPrice: 55,
    image: "/images/castles.webp", imageAlt: "Мирский замок и Несвижский дворец", tag: "Автобусный тур",
    summary: "Два замковых комплекса за один день. Поездка начинается в Минске и возвращается туда же вечером.",
    included: ["Автобус из Минска и обратно", "Сопровождение гида", "Посещение Мира и Несвижа"],
  },
  {
    slug: "minsk-city", name: "Минск за выходные", place: "Минск, Беларусь", country: "belarus", city: "Минск", destinations: ["Минск"],
    format: "city", departure: "2027-06-18", nights: 2, price: 290, childPrice: 190,
    image: "/images/minsk.webp", imageAlt: "Панорама Минска", tag: "Городские экскурсии",
    summary: "Исторический центр, архитектура Минска и время на самостоятельные прогулки.",
    included: ["2 ночи в отеле", "Обзорная экскурсия", "Завтраки"],
  },
  {
    slug: "georgia-mountains", name: "Горные маршруты Грузии", place: "Грузия", country: "georgia", city: "Минск", destinations: [],
    format: "city", departure: "2027-06-16", nights: 4, price: 1380, childPrice: 940,
    image: "/images/mountains.webp", imageAlt: "Горная долина", tag: "Экскурсионная программа",
    summary: "Знакомство с городом и поездка в горы с остановками у панорамных площадок.",
    included: ["Перелёт из Минска и обратно", "4 ночи в отеле", "Выездная экскурсия", "Трансфер"],
  },
];

export function tourPlaces(items:Tour[]) {
  const values = new Map<string,string>(countries.map(c=>[c.value,c.label]));
  for(const item of items) if(!values.has(item.country)) values.set(item.country,item.country);
  return {countries:Array.from(values,([value,label])=>({value,label})),cities:Array.from(new Set([...cities,...items.map(i=>i.city)]))};
}

export function tourDestinations(country: string, tours:Tour[]) {
  return uniqueLocations(tours.filter((tour) => country === "any" || tour.country === country).flatMap((tour) => tour.destinations));
}

export function isDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function numberParam(value: string | null, fallback: number, min: number, max: number) {
  if (value === null || !/^\d+$/.test(value)) return fallback;
  const number = Number(value);
  return Math.min(max, Math.max(min, number));
}

export function startingCriteria(items:Tour[]):Criteria {
  const available=items.filter(t=>t.departure>=minskDate()&&t.capacity!==0);
  const first=available.find(t=>t.format==="sea")??available[0];
  const from=first?.departure??minskDate(14);
  const to=new Date(Date.parse(from)+7*86400000).toISOString().slice(0,10);
  if(!first)return {...defaultCriteria,from,to,format:"any",country:"any",budget:0};
  const format=formats.find(f=>f.value===first.format)!;
  return {...defaultCriteria,from,to,format:first.format,country:first.country,city:first.city,
    minNights:Math.min(format.nights[0],first.nights),maxNights:Math.max(format.nights[1],first.nights),
    budget:first.price*2>5000?0:5000};
}

export function readCriteria(query: URLSearchParams, items=tours): Criteria {
  const {countries,cities}=tourPlaces(items);
  const initial=startingCriteria(items);
  const format = formats.find(({ value }) => value === query.get("format")) ?? formats[3];
  const country = countries.find(({ value }) => value === query.get("country"))?.value ?? format.country;
  const city = cities.find((value) => value === query.get("city")) ?? initial.city;
  const from = query.get("from") ?? "";
  const to = query.get("to") ?? "";
  const minNights = numberParam(query.get("minNights"), format.nights[0], 0, 30);
  const maxNights = numberParam(query.get("maxNights"), format.nights[1], minNights, 30);
  return {
    format: format.value, country, city,
    destination: tourDestinations(country,items).find((value) => value === query.get("destination")) ?? "",
    from: isDate(from) ? from : initial.from,
    to: isDate(to) ? to : initial.to,
    minNights, maxNights: Math.max(minNights, maxNights),
    adults: numberParam(query.get("adults"), 2, 1, 6),
    children: numberParam(query.get("children"), 0, 0, 4),
    budget: query.get("budget") === "" ? 0 : numberParam(query.get("budget"), 5000, 0, 100000),
    hotel: (query.get("hotel") ?? "").trim().slice(0, 80),
    meals: query.get("meals") ?? "",
    minRating: Math.max(0, Math.min(5, Number(query.get("minRating")) || 0)),
  };
}

export function queryString(criteria: Criteria) {
  return new URLSearchParams(Object.entries(criteria).map(([key, value]) => [key, String(value)])).toString();
}

export function toSearchParams(params: Record<string, string | string[] | undefined>) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (typeof value === "string") query.set(key, value);
  }
  return query;
}

export function getTour(slug: string, items=tours) {
  return items.find((tour) => tour.slug === slug);
}

export function totalPrice(tour: Tour, adults: number, children: number) {
  return tour.price * adults + tour.childPrice * children;
}

export function findTours(criteria: Criteria, items=tours) {
  return items.filter((tour) => (tour.departure>=minskDate() && (tour.capacity??24)>=criteria.adults+criteria.children &&
    (criteria.format === "any" || tour.format === criteria.format) &&
    (criteria.country === "any" || tour.country === criteria.country) &&
    (!criteria.destination || tour.destinations.includes(criteria.destination)) &&
    tour.city === criteria.city && tour.departure >= criteria.from && tour.departure <= criteria.to &&
    tour.nights >= criteria.minNights && tour.nights <= criteria.maxNights &&
    (!criteria.hotel || tour.hotel?.toLowerCase().includes(criteria.hotel.toLowerCase())) &&
    (!criteria.meals || tour.meals === criteria.meals) && (!criteria.minRating || (tour.rating ?? 0) >= criteria.minRating) &&
    (!criteria.budget || totalPrice(tour, criteria.adults, criteria.children) <= criteria.budget)
  ));
}

export function money(value: number) {
  return `${new Intl.NumberFormat("ru-RU",{ maximumFractionDigits:2 }).format(value)} BYN`;
}

export function shortDate(value: string) {
  return new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", timeZone: "UTC" })
    .format(new Date(`${value}T12:00:00Z`));
}

export function duration(nights: number) {
  if (nights === 0) return "1 день";
  const ending = nights % 100 >= 11 && nights % 100 <= 14 ? "ночей" : nights % 10 === 1 ? "ночь" : nights % 10 >= 2 && nights % 10 <= 4 ? "ночи" : "ночей";
  return `${nights} ${ending}`;
}

export function groupSize(adults: number, children: number) {
  return `${adults} ${adults === 1 ? "взрослый" : "взрослых"}${children ? `, ${children} ${children === 1 ? "ребёнок" : "детей"}` : ""}`;
}
