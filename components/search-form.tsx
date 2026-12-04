import { cities, countries, type Criteria, formats } from "@/lib/tours";

export function SearchForm({ criteria }: { criteria: Criteria }) {
  return (
    <form className="search-form panel" action="/tours" method="get" aria-label="Параметры поиска">
      <div className="search-fields">
        <label>Формат<select name="format" defaultValue={criteria.format}>
          {formats.map(({ value, label }) => <option key={value} value={value}>{value === "any" ? "Любой отдых" : label}</option>)}
        </select></label>
        <label>Город вылета<select name="city" defaultValue={criteria.city}>
          {cities.map((city) => <option key={city}>{city}</option>)}
        </select></label>
        <label>Страна<select name="country" defaultValue={criteria.country}>
          {countries.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        <label>Вылет с<input name="from" type="date" defaultValue={criteria.from} required /></label>
        <label>Вылет по<input name="to" type="date" defaultValue={criteria.to} required /></label>
        <label>Ночей от<input name="minNights" type="number" min={0} max={30} defaultValue={criteria.minNights} required /></label>
        <label>Ночей до<input name="maxNights" type="number" min={0} max={30} defaultValue={criteria.maxNights} required /></label>
        <label>Взрослые<input name="adults" type="number" min={1} max={6} defaultValue={criteria.adults} required /></label>
        <label>Дети<input name="children" type="number" min={0} max={4} defaultValue={criteria.children} required /></label>
        <label>Бюджет, BYN<input name="budget" type="number" min={0} max={100000} defaultValue={criteria.budget || ""} placeholder="Любой" /></label>
      </div>
      <button className="button button-primary" type="submit">Найти туры</button>
    </form>
  );
}
