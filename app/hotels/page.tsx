import { BedDouble, MapPin } from "lucide-react";
import { LocationPicker } from "@/components/location-picker";
import { defaultHotelSearch, hotelMeals, hotelQuote, hotelRequestSlug, hotelSearchError, hotelSearchParams, hotelSearchQuery, hotels as defaultsList, matchesHotel, validHotelSearch } from "@/lib/hotels";
import { commonCountries, commonDestinationCities, uniqueLocations } from "@/lib/locations";
import { readCatalog } from "@/lib/stage-store";
import { duration, money, shortDate, toSearchParams } from "@/lib/tours";

export const metadata = { title: "Отели" };
export const dynamic = "force-dynamic";
export default async function Hotels({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const catalog = await readCatalog();
  const hotels = catalog.properties ?? defaultsList;
const hotelLocations = [
  { label: "Страны", items: uniqueLocations([...commonCountries, ...hotels.map((hotel) => hotel.country)]) },
  { label: "Города и курорты", items: uniqueLocations([...commonDestinationCities, ...hotels.map((hotel) => hotel.city)]), matchCountry: true },
  { label: "Отели из каталога", items: uniqueLocations(hotels.map((hotel) => hotel.name)) },
];

  const query = toSearchParams(await searchParams);
  const defaults = defaultHotelSearch();
  const parsed = hotelSearchParams(query, defaults);
  const search = parsed.data ?? defaults;
  const valid = parsed.success && validHotelSearch(search);
  const agency = query.get("agency") ?? "";

  const results = valid ? hotels.filter((hotel) => matchesHotel(hotel, search)).map((hotel) => {
    const nightly = catalog.hotelPrices?.[hotel.slug] ?? hotel.price;
    return { hotel, nightly, ...hotelQuote(search, nightly) };
  }).sort((a, b) => a.total - b.total) : [];
  const searchQuery = hotelSearchQuery(search, agency);

  return <div className="container inner-page">
    <a className="back-link" href={agency ? `/agents/cabinet?agency=${encodeURIComponent(agency)}` : "/"}>{agency ? "Кабинет агентства" : "Главная"}</a>
    <h1>Отели</h1>
    <p className="page-intro">Подберите проживание по направлению и датам. Менеджер подтвердит наличие номеров и условия.</p>
    <form className="panel search-form" method="get">
      {agency && <input type="hidden" name="agency" value={agency} />}
      <div className="search-fields">
        <LocationPicker name="place" label="Город, страна или отель" initialValue={query.get("place") ?? search.place}
          groups={hotelLocations} placeholder="Например, Анталья" maxLength={80} />
        <label>Заезд<input name="checkIn" type="date" defaultValue={query.get("checkIn") ?? search.checkIn} required /></label>
        <label>Выезд<input name="checkOut" type="date" defaultValue={query.get("checkOut") ?? search.checkOut} required /></label>
        <label>Взрослые<input name="adults" type="number" min={1} max={6} defaultValue={query.get("adults") ?? search.adults} required /></label>
        <label>Дети<input name="children" type="number" min={0} max={4} defaultValue={query.get("children") ?? search.children} required /></label>
        <label>Категория<select name="stars" defaultValue={search.stars}><option value={0}>Любая</option>{[3, 4, 5].map((stars) => <option key={stars} value={stars}>От {stars} звёзд</option>)}</select></label>
        <label>Питание<select name="meal" defaultValue={search.meal}><option value="any">Любое</option>{Object.entries(hotelMeals).map(([id, name]) => <option value={id} key={id}>{name}</option>)}</select></label>
      </div>
      <button className="button button-primary" type="submit">Найти отель</button>
    </form>

    {!valid && <p className="form-error" role="alert">{hotelSearchError}</p>}
    {valid && <section className="result-section">
      <div className="section-heading"><h2>Варианты проживания</h2><p>{shortDate(search.checkIn)} — {shortDate(search.checkOut)} · Демонстрационные предложения</p></div>
      {results.length > 0 ? <div className="tour-grid">{results.map(({ hotel, nightly, nights, rooms, total }) => <article className="tour-card" key={hotel.slug}>
        <div className="tour-image"><img src={hotel.image} alt={hotel.imageAlt} width={480} height={240} loading="lazy" /><span>{hotel.stars} {hotel.stars === 5 ? "звёзд" : "звезды"}</span></div>
        <div className="tour-body">
          <p className="line-icon"><MapPin size={16} />{hotel.city}, {hotel.country}</p>
          <h3>{hotel.name}</h3>
          <p>{hotelMeals[hotel.meal]} · Номеров {rooms}</p>
          <p>{money(nightly)} за номер в сутки · {duration(nights)}</p>
          <div className="tour-bottom"><div><small>За весь период</small><br /><strong>{money(total)}</strong></div><a className="button button-soft" href={`/hotels/${hotel.slug}?${searchQuery}`}>Подробнее<span className="sr-only"> об отеле {hotel.name}</span></a></div>
        </div>
      </article>)}</div> : <div className="panel empty-state"><BedDouble size={30} /><h3>В демонстрационном каталоге нет подходящих отелей</h3><p>Измените параметры или передайте запрос менеджеру.</p></div>}
      {search.place && <div className="order-actions"><a className="button button-outline" href={`/hotels/${hotelRequestSlug}?${searchQuery}`}>Оставить заявку на подбор отеля</a></div>}
    </section>}
  </div>;
}
