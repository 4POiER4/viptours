import { z } from "zod";
import { flights } from "./stage-data";
import { isDate, shortDate } from "./tours";

export const cabinNames = { economy: "Эконом", business: "Бизнес" };
export const timeNames = { any: "Любое время", morning: "Утро · 06:00–11:59", day: "День · 12:00–17:59", evening: "Вечер · 18:00–23:59", night: "Ночь · 00:00–05:59" };
export const flightCities = ["Москва", "Минск", "Стамбул", "Тбилиси"];

const city = z.string().trim().min(2).max(70);
const departureDate = z.string().refine(isDate);
export const flightSearchSchema = z.object({
  from: city, to: city, date: departureDate, returnDate: z.union([departureDate, z.literal("")]),
  passengers: z.coerce.number().int().min(1).max(9), cabin: z.enum(["economy", "business"]),
  time: z.enum(["any", "morning", "day", "evening", "night"]),
});

export type FlightSearch = z.infer<typeof flightSearchSchema>;

export const defaultFlightSearch: FlightSearch = {
  from: "Москва", to: "Минск", date: "2027-06-14", returnDate: "", passengers: 1, cabin: "economy", time: "any",
};

export function flightSearchParams(query: URLSearchParams, defaults = defaultFlightSearch) {
  return flightSearchSchema.safeParse({
    from: query.get("from") ?? defaults.from, to: query.get("to") ?? defaults.to,
    date: query.get("date") ?? defaults.date, returnDate: query.get("returnDate") ?? defaults.returnDate,
    passengers: query.get("passengers") ?? defaults.passengers, cabin: query.get("cabin") ?? defaults.cabin, time: query.get("time") ?? defaults.time,
  });
}

export function flightSearchQuery(search: FlightSearch, agency: string) {
  return new URLSearchParams({ ...search, passengers: String(search.passengers), ...(agency ? { agency } : {}) }).toString();
}

const sampleFlights = [
  ...flights.map((flight) => ({ ...flight, economy: flight.fares[1].price, business: flight.fares[1].price * 2, baggage: flight.fares[1].baggage, dates: ["2027-06-14", "2027-06-21"] })),
  { slug: "demo-mow-msq-1", number: "Демо 101", from: "Москва", to: "Минск", route: "Москва (MOW) → Минск (MSQ)", out: "09:15", arrive: "10:40", duration: "1 ч 25 мин", economy: 300, business: 640, baggage: "Ручная кладь 8 кг и багаж 23 кг", dates: ["2026-12-09", "2027-06-14"] },
  { slug: "demo-mow-msq-2", number: "Демо 202", from: "Москва", to: "Минск", route: "Москва (MOW) → Минск (MSQ)", out: "18:45", arrive: "20:10", duration: "1 ч 25 мин", economy: 320, business: 680, baggage: "Ручная кладь 8 кг и багаж 23 кг", dates: ["2026-12-09", "2027-06-14"] },
  { slug: "demo-msq-mow-1", number: "Демо 303", from: "Минск", to: "Москва", route: "Минск (MSQ) → Москва (MOW)", out: "12:10", arrive: "13:35", duration: "1 ч 25 мин", economy: 290, business: 620, baggage: "Ручная кладь 8 кг и багаж 23 кг", dates: ["2026-12-16", "2027-06-14", "2027-06-21"] },
];

export function validFlightSearch(search: FlightSearch) {
  return search.from.toLowerCase() !== search.to.toLowerCase()
    && search.date >= new Date().toISOString().slice(0, 10)
    && (!search.returnDate || search.returnDate >= search.date);
}

function matchesTime(out: string, time: FlightSearch["time"]) {
  const hour = Number(out.slice(0, 2));
  return time === "any" || ["night", "morning", "day", "evening"][Math.floor(hour / 6)] === time;
}

export function flightQuotes(search: FlightSearch, markup: 10 | 15) {
  const match = (from: string, to: string, date: string) => sampleFlights.filter((flight) =>
    flight.from.toLowerCase() === from.toLowerCase() && flight.to.toLowerCase() === to.toLowerCase() && flight.dates.includes(date),
  );
  const outbound = match(search.from, search.to, search.date).filter((flight) => matchesTime(flight.out, search.time));
  const inbound = search.returnDate ? match(search.to, search.from, search.returnDate) : [undefined];
  return outbound.flatMap((leg) => inbound.map((back) => {
    const base = (leg[search.cabin] + (back?.[search.cabin] ?? 0)) * search.passengers;
    return { id: back ? `${leg.slug}.${back.slug}` : leg.slug, leg, back, base, total: Math.round(base * (100 + markup)) / 100 };
  })).sort((a, b) => a.total - b.total);
}

export function flightRequestDetails(search: FlightSearch, quote: ReturnType<typeof flightQuotes>[number] | undefined) {
  const parts = [`${cabinNames[search.cabin]} · пассажиров: ${search.passengers}`];
  if (quote) parts.push(`${quote.leg.number} · ${quote.leg.out}–${quote.leg.arrive} · ${quote.leg.baggage}`);
  else parts.push(`Время вылета: ${timeNames[search.time]}`);
  if (search.returnDate) parts.push(`Обратно ${shortDate(search.returnDate)}${quote?.back ? ` · ${quote.back.number} · ${quote.back.out}–${quote.back.arrive}` : ""}`);
  return parts.join(". ");
}
