const citiesByCountry: Record<string, readonly string[]> = {
  Беларусь: ["Минск", "Брест", "Гродно", "Гомель", "Витебск", "Могилёв", "Мир", "Несвиж"],
  Россия: ["Москва", "Санкт-Петербург", "Казань", "Сочи", "Екатеринбург", "Новосибирск", "Калининград", "Самара", "Уфа"],
  Турция: ["Стамбул", "Анталья", "Анкара", "Сиде", "Кемер", "Аланья", "Бодрум", "Даламан", "Измир"],
  ОАЭ: ["Дубай", "Абу-Даби", "Шарджа", "Рас-эль-Хайма"],
  Грузия: ["Тбилиси", "Батуми", "Кутаиси"],
  Армения: ["Ереван"],
  Азербайджан: ["Баку"],
  Казахстан: ["Астана", "Алматы"],
  Узбекистан: ["Ташкент", "Самарканд"],
  Кыргызстан: ["Бишкек"],
  Таджикистан: ["Душанбе"],
  Египет: ["Хургада", "Шарм-эш-Шейх", "Каир"],
  Тунис: ["Тунис", "Монастир"],
  Китай: ["Пекин", "Шанхай", "Гуанчжоу", "Санья", "Хайкоу"],
  Таиланд: ["Бангкок", "Пхукет"],
  Вьетнам: ["Нячанг", "Ханой", "Хошимин"],
  "Шри-Ланка": ["Коломбо"],
  Мальдивы: ["Мале"],
  Индия: ["Дели", "Мумбаи"],
  Индонезия: ["Денпасар"],
  Япония: ["Токио"],
  "Южная Корея": ["Сеул"],
  Сингапур: ["Сингапур"],
  Малайзия: ["Куала-Лумпур"],
  Катар: ["Доха"],
  Оман: ["Маскат"],
  "Саудовская Аравия": ["Эр-Рияд"],
  Италия: ["Рим", "Милан"],
  Польша: ["Варшава"],
  Литва: ["Вильнюс"],
  Латвия: ["Рига"],
  Эстония: ["Таллин"],
  Финляндия: ["Хельсинки"],
  Чехия: ["Прага"],
  Германия: ["Берлин", "Франкфурт", "Мюнхен"],
  Франция: ["Париж"],
  Испания: ["Мадрид", "Барселона"],
  Австрия: ["Вена"],
  Нидерланды: ["Амстердам"],
  Бельгия: ["Брюссель"],
  Великобритания: ["Лондон"],
  Португалия: ["Лиссабон"],
  Греция: ["Афины"],
  Кипр: ["Ларнака"],
  Сербия: ["Белград"],
  Венгрия: ["Будапешт"],
  Швеция: ["Стокгольм"],
  Дания: ["Копенгаген"],
  США: ["Нью-Йорк", "Лос-Анджелес", "Майами"],
  Канада: ["Торонто"],
  Австралия: ["Сидней"],
};

const aliases: Record<string, string> = {
  ОАЭ: "Объединённые Арабские Эмираты UAE",
  "Санкт-Петербург": "Петербург СПб LED",
  "Анталья": "Анталия Antalya AYT",
  "Абу-Даби": "Абу Даби Abu Dhabi AUH",
  "Москва": "Moscow MOW SVO DME VKO",
  "Минск": "Minsk MSQ",
  "Дубай": "Dubai DXB DWC",
  "Стамбул": "Istanbul IST SAW",
  "Санья": "Хайнань Sanya SYX",
  "Шарм-эш-Шейх": "Шарм-эль-Шейх Шарм эль Шейх SSH",
};

export function uniqueLocations(values: readonly string[]) {
  return [...new Set(values)].sort((a, b) => a.localeCompare(b, "ru"));
}

export const commonCountries = uniqueLocations(Object.keys(citiesByCountry));
export const commonDestinationCities = uniqueLocations(Object.values(citiesByCountry).flat());
const countryOf = new Map(Object.entries(citiesByCountry).flatMap(([country, cities]) =>
  cities.map((city) => [city, country] as const),
));

export function locationSearchKey(value: string) {
  return value.trim().toLocaleLowerCase("ru").replaceAll("ё", "е").replace(/[-–—.\s]+/gu, "");
}

export function locationMatches(item: string, query: string, includeCountry = false) {
  const country = includeCountry ? countryOf.get(item) : undefined;
  return [item, aliases[item], country, country && aliases[country]].some(
    (part) => part && locationSearchKey(part).includes(query),
  );
}
