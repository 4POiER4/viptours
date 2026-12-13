import { minskDate } from "./stage-data";
import { z } from "zod";
import { isDate } from "./tours";

export const hotelMeals = {
  room: "Без питания",
  breakfast: "Завтрак включён",
  all: "Всё включено",
};

export type Hotel = {
  slug: string;
  name: string;
  city: string;
  country: string;
  stars: 3 | 4 | 5;
  meal: keyof typeof hotelMeals;
  price: number;
  image: string;
  imageAlt: string;
  amenities: string[];
};

export const hotels: readonly Hotel[] = [
  { slug: "minsk-city", name: "Минск Сити", city: "Минск", country: "Беларусь", stars: 3, meal: "breakfast", price: 180, image: "/images/minsk.webp", imageAlt: "Городской пейзаж Минска", amenities: ["Завтрак", "Wi-Fi", "Хранение багажа"] },
  { slug: "minsk-park", name: "Минск Парк", city: "Минск", country: "Беларусь", stars: 4, meal: "room", price: 240, image: "/images/minsk.webp", imageAlt: "Городской пейзаж Минска", amenities: ["Семейные номера", "Парковка", "Wi-Fi"] },
  { slug: "antalya-beach", name: "Antalya Beach", city: "Анталья", country: "Турция", stars: 4, meal: "all", price: 390, image: "/images/antalya.webp", imageAlt: "Средиземноморское побережье", amenities: ["Пляж", "Бассейн", "Детская зона"] },
  { slug: "side-family", name: "Side Family", city: "Сиде", country: "Турция", stars: 5, meal: "all", price: 510, image: "/images/side.webp", imageAlt: "Побережье Сиде на закате", amenities: ["Семейные номера", "Бассейн", "Пляж"] },
  { slug: "kemer-coast", name: "Kemer Coast", city: "Кемер", country: "Турция", stars: 4, meal: "breakfast", price: 310, image: "/images/resort.webp", imageAlt: "Курортная зона с бассейном", amenities: ["Завтрак", "Бассейн", "Wi-Fi"] },
];

export const hotelSearchSchema = z.object({
  place: z.string().trim().max(80),
  checkIn: z.string().refine(isDate),
  checkOut: z.string().refine(isDate),
  adults: z.coerce.number().int().min(1).max(6),
  children: z.coerce.number().int().min(0).max(4),
  stars: z.coerce.number().int().min(0).max(5),
  meal: z.enum(["any", "room", "breakfast", "all"]),
});

export type HotelSearch = z.infer<typeof hotelSearchSchema>;
export const hotelRequestSlug = "request";
export const hotelSearchError = "Проверьте даты, количество гостей и параметры поиска. Выезд должен быть позже заезда.";
const dayMs = 86_400_000;

export function defaultHotelSearch(place = ""): HotelSearch {
  const now = Date.now();
  const dateAfter = (days: number) => new Date(now + days * dayMs).toISOString().slice(0, 10);
  return { place, checkIn: dateAfter(14), checkOut: dateAfter(18), adults: 2, children: 0, stars: 0, meal: "any" };
}

export function hotelSearchParams(query: URLSearchParams, defaults = defaultHotelSearch()) {
  return hotelSearchSchema.safeParse({
    place: query.get("place") ?? defaults.place,
    checkIn: query.get("checkIn") ?? defaults.checkIn,
    checkOut: query.get("checkOut") ?? defaults.checkOut,
    adults: query.get("adults") ?? defaults.adults,
    children: query.get("children") ?? defaults.children,
    stars: query.get("stars") ?? defaults.stars,
    meal: query.get("meal") ?? defaults.meal,
  });
}

export function hotelSearchQuery(search: HotelSearch, agency = "") {
  return new URLSearchParams({
    ...search, adults: String(search.adults), children: String(search.children), stars: String(search.stars),
    ...(agency ? { agency } : {}),
  }).toString();
}

export function validHotelSearch(search: HotelSearch) {
  return search.checkOut > search.checkIn && search.checkIn >= minskDate();
}

const normalizePlace = (value: string) => value.trim().toLowerCase().replaceAll("ё", "е");

export function matchesHotel(hotel: Hotel, search: HotelSearch) {
  const place = normalizePlace(search.place);
  return [hotel.city, hotel.country, hotel.name].some((value) => normalizePlace(value).includes(place))
    && hotel.stars >= search.stars && (search.meal === "any" || hotel.meal === search.meal);
}

export function hotelQuote(search: HotelSearch, nightlyPrice = 0) {
  const nights = (Date.parse(search.checkOut) - Date.parse(search.checkIn)) / dayMs;
  const rooms = Math.max(Math.ceil(search.adults / 2), Math.ceil((search.adults + search.children) / 3));
  return { nights, rooms, total: nightlyPrice * nights * rooms };
}
