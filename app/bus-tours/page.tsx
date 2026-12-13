import {readCatalog} from "@/lib/stage-store";
import { BusFront, CalendarDays, MapPin } from "lucide-react";
import { LocationPicker } from "@/components/location-picker";
import { locationSearchKey, uniqueLocations } from "@/lib/locations";
import { busTours as defaultsList } from "@/lib/stage-data";
import { money, shortDate, toSearchParams } from "@/lib/tours";

export const metadata = { title: "Автобусные туры" };
export default async function BusResults({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const catalog = await readCatalog();
  const busTours = catalog.busTrips ?? defaultsList;
const busCities = uniqueLocations(busTours.map(({ city }) => city));
const busCountries = uniqueLocations(busTours.map(({ country }) => country));
const destinations = (route: string) => route.split(" → ").slice(1, -1);
const busDestinations = uniqueLocations(busTours.flatMap(({ route }) => destinations(route)));

  const q = Object.fromEntries(toSearchParams(await searchParams));
  const place = locationSearchKey(q.place ?? "");
  const routes = busTours.filter((item) => (!q.city || q.city === item.city) &&
    (!place || [item.country, item.name, ...destinations(item.route)].some((value) => locationSearchKey(value).includes(place))) &&
    (!q.from || item.date >= q.from) && (!q.to || item.date <= q.to) && (!q.days || item.days <= Number(q.days)) && (!q.budget || item.price <= Number(q.budget)));
  const agency = typeof q.agency === "string" && /^[a-f0-9-]{36}$/.test(q.agency) ? q.agency : "";

  return <div className="container inner-page">
    <a className="back-link" href={agency ? `/agents/cabinet?agency=${agency}` : "/"}>{agency ? "Кабинет агентства" : "Главная"}</a>
    <h1>Автобусные туры</h1><p className="page-intro">Поездки из Беларуси с маршрутом и программой по дням.</p>
    <form className="panel search-form" method="get">
      {agency && <input type="hidden" name="agency" value={agency} />}
      <div className="search-fields">
        <label>Город отправления<select name="city" defaultValue={q.city ?? ""}><option value="">Любой город</option>{busCities.map((city) => <option key={city}>{city}</option>)}</select></label>
        <LocationPicker name="place" label="Направление" placeholder="Город или страна" initialValue={q.place}
          groups={[{ label: "Страны", items: busCountries }, { label: "Города", items: busDestinations, matchCountry: true }]} />
        <label>Дата с<input name="from" type="date" defaultValue={q.from} /></label>
        <label>Дата по<input name="to" type="date" defaultValue={q.to} /></label>
        <label>Цена до, BYN<input type="number" name="budget" min={1} max={10000} defaultValue={q.budget} /></label>
        <label>Длительность<select name="days" defaultValue={q.days ?? ""}><option value="">Любая</option><option value="1">1 день</option><option value="2">До 2 дней</option></select></label>
      </div>
      <button className="button button-primary" type="submit">Найти поездку</button>
    </form>
    <section className="result-section"><div className="section-heading"><h2>Выезды</h2><p>Демонстрационные предложения</p></div>
      {routes.length ? <div className="tour-grid">{routes.map((item) => <article className="tour-card" key={item.slug}>
        <div className="tour-image"><img src={item.photo} alt="Беларусь" width={480} height={240} loading="lazy" /><span>Автобусный тур</span></div>
        <div className="tour-body"><p className="line-icon"><MapPin size={16} />{item.route}</p><h3>{item.name}</h3><p className="line-icon"><CalendarDays size={16} />{shortDate(item.date)} · {item.days} дн.</p>
          <div className="tour-bottom"><strong>{money(item.price)}</strong><a className="button button-soft" href={`/bus-tours/${item.slug}${agency ? `?agency=${agency}` : ""}`}>Программа</a></div>
        </div></article>)}</div> : <div className="panel empty-state"><BusFront size={30} /><h2>Подходящих выездов нет</h2><p>Попробуйте другие даты, город или направление.</p></div>}
    </section>
  </div>;
}
