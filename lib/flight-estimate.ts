import airports from "./flight-airports.json";
import type { FlightSearch } from "./flight-quotes";

type Coordinates = readonly [latitude: number, longitude: number];

const airportCoordinates = new Map<string, Coordinates>();
const cityAirportCodes = new Map<string, string>();

function cityKey(value: string) {
  return value.trim().toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").replace(/[^\p{L}\p{N}]+/gu, "");
}

for (const [code, city, latitude, longitude] of airports as [string, string, number, number][]) {
  const coordinates = [latitude, longitude] as const;
  airportCoordinates.set(code, coordinates);
  const key = cityKey(city);
  if (!cityAirportCodes.has(key)) cityAirportCodes.set(key, code);
}

const commonCities = {
  "Минск": "MSQ", "Москва": "SVO", "Казань": "KZN", "Санкт-Петербург": "LED",
  "Сочи": "AER", "Екатеринбург": "SVX", "Новосибирск": "OVB", "Калининград": "KGD",
  "Краснодар": "KRR", "Самара": "KUF", "Уфа": "UFA", "Тюмень": "TJM",
  "Нижний Новгород": "GOJ", "Пермь": "PEE", "Омск": "OMS", "Красноярск": "KJA",
  "Иркутск": "IKT", "Хабаровск": "KHV", "Владивосток": "VVO", "Мурманск": "MMK",
  "Брест": "BQT", "Гомель": "GME", "Гродно": "GNA", "Витебск": "VTB",
  "Стамбул": "IST", "Абу-Даби": "AUH", "Дубай": "DXB", "Шарджа": "SHJ", "Рас-эль-Хайма": "RKT",
  "Анталья": "AYT", "Бодрум": "BJV", "Даламан": "DLM", "Измир": "ADB", "Анкара": "ESB",
  "Тбилиси": "TBS", "Батуми": "BUS", "Кутаиси": "KUT", "Ереван": "EVN", "Баку": "GYD",
  "Астана": "NQZ", "Алматы": "ALA", "Ташкент": "TAS", "Самарканд": "SKD", "Бишкек": "FRU",
  "Душанбе": "DYU", "Бейрут": "BEY", "Доха": "DOH", "Маскат": "MCT", "Эр-Рияд": "RUH",
  "Хургада": "HRG", "Шарм-эш-Шейх": "SSH", "Каир": "CAI", "Тунис": "TUN", "Монастир": "MIR",
  "Санья": "SYX", "Хайкоу": "HAK", "Пекин": "PEK", "Шанхай": "PVG", "Гуанчжоу": "CAN", "Гонконг": "HKG",
  "Бангкок": "BKK", "Пхукет": "HKT", "Нячанг": "CXR", "Ханой": "HAN", "Хошимин": "SGN",
  "Коломбо": "CMB", "Мале": "MLE", "Дели": "DEL", "Мумбаи": "BOM", "Токио": "HND",
  "Сеул": "ICN", "Сингапур": "SIN", "Куала-Лумпур": "KUL", "Денпасар": "DPS", "Занзибар": "ZNZ",
  "Варшава": "WAW", "Вильнюс": "VNO", "Рига": "RIX", "Таллин": "TLL", "Хельсинки": "HEL",
  "Прага": "PRG", "Берлин": "BER", "Франкфурт": "FRA", "Мюнхен": "MUC", "Вена": "VIE",
  "Париж": "CDG", "Амстердам": "AMS", "Брюссель": "BRU", "Лондон": "LHR", "Рим": "FCO",
  "Милан": "MXP", "Мадрид": "MAD", "Барселона": "BCN", "Лиссабон": "LIS", "Афины": "ATH",
  "Ларнака": "LCA", "Белград": "BEG", "Будапешт": "BUD", "Стокгольм": "ARN", "Копенгаген": "CPH",
  "Нью-Йорк": "JFK", "Торонто": "YYZ", "Лос-Анджелес": "LAX", "Майами": "MIA", "Сидней": "SYD",
};

const cityAliases = new Map(Object.entries({
  ...commonCities,
  "Петербург": "LED", "СПб": "LED", "Анталия": "AYT", "Хайнань": "SYX",
  "Шарм-эль-Шейх": "SSH", "MOW": "SVO", "NYC": "JFK", "LON": "LHR", "PAR": "CDG",
}).map(([city, code]) => [cityKey(city), code]));

export const suggestedFlightCities = Object.keys(commonCities);
export const flightEstimateId = "route-estimate";
export const flightEstimateMarkup = 15;

// Direct one-way economy offers observed in FlightPowers on 2026-12-08.
// The USD/BYN exchange rate is the NBRB rate for that observation date.
const exchangeRate = 3.0338;
const monthlyFareSamples = [
  { from: "MSQ", to: "DXB", date: "2026-12-22", usd: 566 },
  { from: "MSQ", to: "DXB", date: "2027-01-26", usd: 479 },
  { from: "MSQ", to: "DXB", date: "2027-02-16", usd: 670 },
  { from: "SAW", to: "AUH", date: "2026-12-15", usd: 206 },
  { from: "SAW", to: "AUH", date: "2027-01-19", usd: 136 },
  { from: "SAW", to: "AUH", date: "2027-02-16", usd: 178 },
  { from: "IST", to: "AUH", date: "2026-12-15", usd: 267 },
  { from: "IST", to: "AUH", date: "2027-02-16", usd: 243 },
];
const datedFareSamples = [{ from: "SVO", to: "SYX", date: "2027-01-02", usd: 725 }];

function airportCodeFor(value: string) {
  const airport = value.match(/\(([a-z]{3})\)\s*$/i)?.[1]?.toUpperCase();
  if (airport && airportCoordinates.has(airport)) return airport;
  const key = cityKey(value);
  const code = cityAliases.get(key) ?? value.trim().toUpperCase();
  return airportCoordinates.has(code) ? code : cityAirportCodes.get(key);
}

function monthlyEconomyFare(origin: string, from: string | undefined, to: string | undefined, date: string) {
  const originKey = cityKey(origin);
  const cityAirports = ["стамбул", "istanbul"].includes(originKey) ? ["IST", "SAW"] : [from];
  const month = date.slice(0, 7);
  const matches = monthlyFareSamples.filter((sample) =>
    cityAirports.includes(sample.from) && sample.to === to && sample.date.startsWith(month),
  );
  if (!matches.length) return undefined;
  return Math.min(...matches.map((sample) => sample.usd)) * exchangeRate;
}

function economyFare(origin: string, from: string | undefined, to: string | undefined, date: string) {
  const sample = datedFareSamples.find((entry) => entry.from === from && entry.to === to && entry.date === date);
  return sample ? { price: sample.usd * exchangeRate, exactDate: true } : {
    price: monthlyEconomyFare(origin, from, to, date), exactDate: false,
  };
}

function directDistance(from: Coordinates, to: Coordinates) {
  const radians = (degrees: number) => degrees * Math.PI / 180;
  const latitude = radians(to[0] - from[0]);
  const longitude = radians(to[1] - from[1]);
  const square = Math.sin(latitude / 2) ** 2
    + Math.cos(radians(from[0])) * Math.cos(radians(to[0])) * Math.sin(longitude / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(Math.min(1, square)));
}

export function flightEstimate(search: FlightSearch) {
  const originCode = airportCodeFor(search.from);
  const destinationCode = airportCodeFor(search.to);
  const from = originCode ? airportCoordinates.get(originCode) : undefined;
  const to = destinationCode ? airportCoordinates.get(destinationCode) : undefined;
  // Budget estimates in BYN. The airport directory contributes coordinates only.
  const distance = from && to ? directDistance(from, to) : undefined;
  const economyPerLeg = distance === undefined ? 450 : Math.round((120 + distance * 0.16) / 10) * 10;
  const outwardFare = economyFare(search.from, originCode, destinationCode, search.date);
  const outbound = outwardFare.price;
  const inbound = search.returnDate
    ? economyFare(search.to, destinationCode, originCode, search.returnDate).price
    : undefined;
  const outboundBase = outbound ?? economyPerLeg;
  const inboundBase = search.returnDate ? inbound ?? economyPerLeg : 0;
  const cabinMultiplier = search.cabin === "business" ? 2 : 1;
  const base = (outboundBase + inboundBase) * search.passengers * cabinMultiplier;

  const hasSavedPrice = outbound !== undefined || inbound !== undefined;
  let basis = distance === undefined ? "Общий ориентир. Менеджер уточнит города и маршрут." : "Расчёт по расстоянию.";
  if (hasSavedPrice) {
    basis = search.returnDate && (outbound === undefined || inbound === undefined)
      ? "Одна сторона оценена по сохранённой цене, другая по расстоянию."
      : outwardFare.exactDate ? "Ориентир по сохранённой цене на выбранную дату." : "Ориентир по сохранённым ценам на выбранный месяц.";
    if (search.cabin === "business") basis += " Бизнес-класс рассчитан от цены эконома.";
  }

  return {
    total: Math.round(base * (100 + flightEstimateMarkup)) / 100,
    basis,
  };
}
