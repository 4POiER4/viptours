import { Plane } from "lucide-react";
import { cabinNames, defaultFlightSearch, flightCities, flightQuotes, flightSearchParams, flightSearchQuery, timeNames, validFlightSearch } from "@/lib/flight-quotes";
import { flightMarkup, visitScope } from "@/lib/stage-store";
import { money, shortDate, toSearchParams } from "@/lib/tours";
import { intercityFlightProgram, intercityProgramUrl, matchingFlightPrograms } from "@/lib/intercity-program";

export const metadata = { title: "Авиабилеты" };
export const dynamic = "force-dynamic";

export default async function FlightSearch({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = toSearchParams(await searchParams);
  const parsed = flightSearchParams(query);
  const search = parsed.data ?? defaultFlightSearch;
  const agency = query.get("agency") ?? "";
  const valid = parsed.success && validFlightSearch(search);
  const [snapshot, markup] = valid ? await Promise.all([intercityFlightProgram(), visitScope().then((scope) => flightMarkup(scope))]) : [null, 10] as const;
  const programs = valid ? matchingFlightPrograms(snapshot, search) : [];
  const offers = valid && !programs.length ? flightQuotes(search, markup) : [];
  const cities = [...new Set([...flightCities, ...(snapshot?.programs ?? []).flatMap((program) => [program.from, program.to])])];
  const destinations = [...new Set([...cities, ...(snapshot?.programs ?? []).map((program) => program.country)])];
  const queryString = flightSearchQuery(search, agency);

  return <div className="container inner-page">
    <a className="back-link" href={agency ? `/agents?agency=${encodeURIComponent(agency)}` : "/"}>{agency ? "Кабинет агентства" : "Главная"}</a>
    <h1>Авиабилеты</h1><p className="page-intro">Выберите перелёт и оставьте заявку. Менеджер подтвердит цену и оформит билет после согласования.</p>
    <form className="panel search-form" method="get">
      {agency && <input type="hidden" name="agency" value={agency} />}
      <div className="search-fields">
        <label>Откуда<input name="from" list="flight-cities" maxLength={70} defaultValue={query.get("from") ?? search.from} required /></label>
        <label>Куда<input name="to" list="flight-destinations" placeholder="Город или страна" maxLength={70} defaultValue={query.get("to") ?? search.to} required /></label>
        <datalist id="flight-cities">{cities.map((city) => <option key={city} value={city} />)}</datalist>
        <datalist id="flight-destinations">{destinations.map((destination) => <option key={destination} value={destination} />)}</datalist>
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
