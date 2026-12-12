import { CalendarDays, MapPin } from "lucide-react";
import { LocationPicker } from "@/components/location-picker";
import { locationSearchKey, uniqueLocations } from "@/lib/locations";
import { excursions } from "@/lib/stage-data";
import { readCatalog } from "@/lib/stage-store";
import { money } from "@/lib/tours";

const excursionLocations = [
  { label: "Страны", items: uniqueLocations(excursions.map(({ country }) => country)) },
  { label: "Города", items: uniqueLocations(excursions.flatMap(({ destinations }) => destinations)), matchCountry: true },
];

export default async function Excursions({ searchParams }: { searchParams: Promise<{ agency?: string; place?: string }> }) {
  const catalog = await readCatalog();
  const { agency, place: rawPlace } = await searchParams;
  const agencyId = typeof agency === "string" && /^[a-f0-9-]{36}$/.test(agency) ? agency : "";
  const agentQuery = agencyId ? `?agency=${agencyId}` : "";
  const place = typeof rawPlace === "string" ? rawPlace : "";
  const query = locationSearchKey(place);
  const matches = excursions.filter((item) => !query || [item.country, ...item.destinations].some((value) => locationSearchKey(value).includes(query)));

  return <div className="container inner-page"><a className="back-link" href={agentQuery ? `/agents/cabinet${agentQuery}` : "/"}>{agentQuery ? "Кабинет агентства" : "Главная"}</a>
    <h1>Экскурсии</h1><p className="page-intro">Программы с гидом, расписанием и выбором мест.</p>
    <form className="panel search-form" method="get">
      {agencyId && <input type="hidden" name="agency" value={agencyId} />}
      <div className="search-fields"><LocationPicker name="place" label="Город или страна" placeholder="Например, Минск" initialValue={place} groups={excursionLocations} /></div>
      <button className="button button-primary" type="submit">Найти экскурсии</button>
    </form>
    {matches.length ? <div className="tour-grid result-section">{matches.map((item) => <article className="tour-card" key={item.slug}>
      <div className="tour-image"><img src={item.photo} alt={item.route} width={480} height={240} /><span>{item.language}</span></div>
      <div className="tour-body"><p className="line-icon"><MapPin size={16} />{item.route}</p><h3>{catalog.excursionTitles?.[item.slug] ?? item.name}</h3><p className="line-icon"><CalendarDays size={16} />{item.time}</p>
        <div className="tour-bottom"><strong>{money(catalog.excursionPrices[item.slug] ?? item.price)}</strong><a className="button button-soft" href={`/excursions/${item.slug}${agentQuery}`}>Выбрать дату</a></div>
      </div>
    </article>)}</div> : <div className="panel empty-state"><h2>По этому направлению экскурсий пока нет</h2><p>Выберите другой город или страну в списке.</p></div>}
  </div>;
}
