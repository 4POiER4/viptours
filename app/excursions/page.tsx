import { CalendarDays, MapPin } from "lucide-react";
import { excursions } from "@/lib/stage-data";
import { readCatalog, visitScope } from "@/lib/stage-store";
import { money } from "@/lib/tours";

export default async function Excursions({searchParams}: {searchParams:Promise<{agency?:string}>}) {
  const catalog = await readCatalog(await visitScope());
  const { agency } = await searchParams;
  const agentQuery = typeof agency === "string" && /^[a-f0-9-]{36}$/.test(agency) ? `?agency=${agency}` : "";
  return <div className="container inner-page"><a className="back-link" href={agentQuery ? "/agents" : "/"}>{agentQuery ? "Кабинет агентства" : "Главная"}</a>
    <h1>Экскурсии</h1><p className="page-intro">Программы с гидом, расписанием и выбором мест.</p>
    <div className="tour-grid result-section">{excursions.map((item) => <article className="tour-card" key={item.slug}>
      <div className="tour-image"><img src={item.photo} alt={item.route} width={480} height={240} /><span>{item.language}</span></div>
      <div className="tour-body"><p className="line-icon"><MapPin size={16} />{item.route}</p><h3>{catalog.excursionTitles?.[item.slug] ?? item.name}</h3><p className="line-icon"><CalendarDays size={16} />{item.time}</p>
        <div className="tour-bottom"><strong>{money(catalog.excursionPrices[item.slug] ?? item.price)}</strong><a className="button button-soft" href={`/excursions/${item.slug}${agentQuery}`}>Выбрать дату</a></div>
      </div>
    </article>)}</div>
  </div>;
}
