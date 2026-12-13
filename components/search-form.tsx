import { tourPlaces, type Tour, type Criteria, formats } from "@/lib/tours";
import { TourDestinationFields } from "./tour-destination-fields";

export function SearchForm({items, criteria, agency }: {items:Tour[]; criteria: Criteria; agency?: string }) {
  const {cities}=tourPlaces(items);
  return (
    <form className="search-form panel" action="/tours" method="get" aria-label="Параметры поиска">
      {agency && <input type="hidden" name="agency" value={agency} />}
      <div className="search-fields">
        <label>Формат<select name="format" defaultValue={criteria.format}>
          {formats.map(({ value, label }) => <option key={value} value={value}>{value === "any" ? "Любой отдых" : label}</option>)}
        </select></label>
        <label>Город вылета<select name="city" defaultValue={criteria.city}>
          {cities.map((city) => <option key={city}>{city}</option>)}
        </select></label>
        <TourDestinationFields items={items} key={`${criteria.country}:${criteria.destination}`} initial={{ country: criteria.country, destination: criteria.destination }} />
        <label>Вылет с<input name="from" type="date" defaultValue={criteria.from} required /></label>
        <label>Вылет по<input name="to" type="date" defaultValue={criteria.to} required /></label>
        <label>Ночей от<input name="minNights" type="number" min={0} max={30} defaultValue={criteria.minNights} required /></label>
        <label>Ночей до<input name="maxNights" type="number" min={0} max={30} defaultValue={criteria.maxNights} required /></label>
        <label>Взрослые<input name="adults" type="number" min={1} max={6} defaultValue={criteria.adults} required /></label>
        <label>Дети<input name="children" type="number" min={0} max={4} defaultValue={criteria.children} required /></label>
        <label>Бюджет, BYN<input name="budget" type="number" min={0} max={100000} defaultValue={criteria.budget || ""} placeholder="Любой" /></label>
      </div>
      <details className="filter-details" open={Boolean(criteria.hotel || criteria.meals || criteria.minRating)}><summary>Отель, питание и рейтинг</summary>
        <div className="search-fields">
          <label>Отель<input name="hotel" defaultValue={criteria.hotel} maxLength={80} placeholder="Название отеля" /></label>
          <label>Питание<select name="meals" defaultValue={criteria.meals}><option value="">Любое</option><option value="all">Всё включено</option><option value="half">Завтрак и ужин</option><option value="breakfast">Завтраки</option></select></label>
          <label>Рейтинг от<select name="minRating" defaultValue={criteria.minRating}><option value="0">Любой</option><option value="4">4</option><option value="4.3">4,3</option><option value="4.5">4,5</option></select></label>
        </div></details>
      <button className="button button-primary" type="submit">Найти туры</button>
    </form>
  );
}
