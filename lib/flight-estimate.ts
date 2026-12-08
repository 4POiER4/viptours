import airports from "./flight-airports.json";
import type { FlightSearch } from "./flight-quotes";

type Coordinates = readonly [latitude: number, longitude: number];

const airportCoordinates = new Map<string, Coordinates>();
const cityCoordinates = new Map<string, Coordinates>();

function cityKey(value: string) {
  return value.trim().toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").replace(/[^\p{L}\p{N}]+/gu, "");
}

for (const [code, city, latitude, longitude] of airports as [string, string, number, number][]) {
  const coordinates = [latitude, longitude] as const;
  airportCoordinates.set(code, coordinates);
  const key = cityKey(city);
  if (!cityCoordinates.has(key)) cityCoordinates.set(key, coordinates);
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

function coordinatesFor(value: string) {
  const airport = value.match(/\(([a-z]{3})\)\s*$/i)?.[1]?.toUpperCase();
  if (airport && airportCoordinates.has(airport)) return airportCoordinates.get(airport);
  const key = cityKey(value);
  return airportCoordinates.get(cityAliases.get(key) ?? value.trim().toUpperCase()) ?? cityCoordinates.get(key);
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
  const from = coordinatesFor(search.from);
  const to = coordinatesFor(search.to);
  // Budget estimates in BYN. The airport directory contributes coordinates only.
  const distance = from && to ? directDistance(from, to) : undefined;
  const economyPerLeg = distance === undefined ? 450 : Math.round((120 + distance * 0.16) / 10) * 10;
  const legs = search.returnDate ? 2 : 1;
  const cabinMultiplier = search.cabin === "business" ? 2 : 1;
  const base = economyPerLeg * search.passengers * legs * cabinMultiplier;

  return {
    total: Math.round(base * (100 + flightEstimateMarkup)) / 100,
    basedOnDistance: distance !== undefined,
  };
}
