import { Plane } from "lucide-react";
import { FlightLocation } from "@/components/flight-location";
import { cabinNames, defaultFlightSearch, flightCities, flightQuotes, flightSearchParams, flightSearchQuery, timeNames, validFlightSearch } from "@/lib/flight-quotes";
import { flightMarkup, visitScope } from "@/lib/stage-store";
import { money, shortDate, toSearchParams } from "@/lib/tours";
import { intercityFlightProgram, intercityProgramUrl, matchingFlightPrograms } from "@/lib/intercity-program";

export const metadata = { title: "Авиабилеты" };
export const dynamic = "force-dynamic";

function countryLabel(country: string) {
  return country === "ОАЭ" ? country : country.toLocaleLowerCase("ru").replace(/(^|[- ])\p{L}/gu, (part) => part.toLocaleUpperCase("ru"));
}

export default async function FlightSearch({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = toSearchParams(await searchParams);
  const parsed = flightSearchParams(query);
  const search = parsed.data ?? defaultFlightSearch;
  const agency = query.get("agency") ?? "";
  const valid = parsed.success && validFlightSearch(search);
  const snapshot = await intercityFlightProgram();
  const programs = valid ? matchingFlightPrograms(snapshot, search) : [];
  const offers = valid && !programs.length ? flightQuotes(search, await flightMarkup(await visitScope())) : [];
  const cities = [...new Set([...flightCities, ...(snapshot?.programs ?? []).flatMap((program) => [program.from, program.to])])].sort((a, b) => a.localeCompare(b, "ru"));
  const countries = [...new Set((snapshot?.programs ?? []).map(({ country }) => countryLabel(country)))].sort((a, b) => a.localeCompare(b, "ru"));
  const cityGroup = { label: "Города", items: cities };
  const destinationGroups = countries.length ? [{ label: "Страны", items: countries }, cityGroup] : [cityGroup];
  const queryString = flightSearchQuery(search, agency);

  return <div className="container inner-page">
    <a className="back-link" href={agency ? `/agents?agency=${encodeURIComponent(agency)}` : "/"}>{agency ? "Кабинет агентства" : "Главная"}</a>
    <h1>Авиабилеты</h1><p className="page-intro">Выберите перелёт и оставьте заявку. Менеджер подтвердит цену и оформит билет после согласования.</p>
    <form className="panel search-form" method="get">
      {agency && <input type="hidden" name="agency" value={agency} />}
      <div className="search-fields">
        <FlightLocation name="from" label="Откуда" initialValue={query.get("from") ?? search.from} groups={[cityGroup]} />
        <FlightLocation name="to" label="Куда" initialValue={query.get("to") ?? search.to} groups={destinationGroups} />
        <label>Дата вылета<input name="date" type="date" defaultValue={query.get("date") ?? search.date} required /></label>
        <label>Обратно, если нужно<input name="returnDate" type="date" defaultValue={query.get("returnDate") ?? search.returnDate} /></label>
        <label>Время вылета<select name="time" defaultValue={search.time}>{Object.entries(timeNames).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
        <label>Пассажиры<input name="passengers" type="number" min={1} max={9} defaultValue={search.passengers} required /></label>
        <label>Класс<select name="cabin" defaultValue={search.cabin}>{Object.entries(cabinNames).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
      </div>
      <button className="button button-primary" type="submit">Найти рейсы</button>
    </form>
    {!valid && <p className="form-error" role="alert">Укажите разные города, текущую или будущую дату вылета и корректную дату возвращения.</p>}
    {valid && <section className="result-section">
      <div className="section-heading"><h2>Варианты перелёта</h2><p>{shortDate(search.date)} · {cabinNames[search.cabin]}</p></div>
      {programs.length > 0 && <>
        <p className="muted">Направления из полётной программы. Менеджер подтвердит дату и время вылета, класс, места и цену{search.returnDate ? ", включая обратный перелёт" : ""}. <a className="text-link" href={intercityProgramUrl}>Источник: ИНТЕРСИТИ</a></p>
        {snapshot && <p className="muted">Данные получены {new Date(snapshot.fetchedAt).toLocaleDateString("ru-RU", { timeZone: "Europe/Minsk" })}.</p>}
        <div className="flight-results">{programs.map((program) => <article className="panel flight-row" key={program.id}>
          <div><p className="line-icon"><Plane size={17} />{program.carrier} · Полётная программа</p><h3>{program.from} → {program.to}</h3><p>Период программы: {program.period}</p></div>
          <div><strong>Цена по запросу</strong><p>Уточним перелёт на вашу дату.</p><a className="button button-primary" href={`/flights/${encodeURIComponent(program.id)}?${queryString}`}>Уточнить цену</a></div>
        </article>)}</div>
      </>}
      {offers.length > 0 && <><p className="muted">Тестовый каталог. Предварительные цены включают сервисный сбор VIP TOURS.</p><div className="flight-results">{offers.map(({ id, leg, back, total }) => <article className="panel flight-row" key={id}>
        <div><p className="line-icon"><Plane size={17} />{leg.number} · прямой рейс</p><h3>{leg.route}</h3><div className="flight-clock"><strong>{leg.out}</strong><span>{leg.duration}</span><strong>{leg.arrive}</strong></div>
          {back && <p>Обратно {shortDate(search.returnDate)} · {back.out}–{back.arrive}</p>}
        </div>
        <div><p>{leg.baggage}</p><p><strong>{money(total)}</strong> · за всех пассажиров</p><a className="button button-primary" href={`/flights/${id}?${queryString}`}>Оставить заявку<span className="sr-only"> на {leg.number}, {leg.out}</span></a></div>
      </article>)}</div></>}
      {!programs.length && !offers.length && <div className="panel empty-state"><Plane size={30} /><h3>На стенде нет вариантов по этим параметрам</h3><p>Передайте маршрут менеджеру для подбора.</p></div>}
      <div className="order-actions"><a className="button button-outline" href={`/flights/request?${queryString}`}>Попросить менеджера подобрать рейс</a></div>
    </section>}
  </div>;
}
