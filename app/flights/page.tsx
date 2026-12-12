import { Plane } from "lucide-react";
import { LocationPicker } from "@/components/location-picker";
import { cabinNames, defaultFlightSearch, flightQuotes, flightSearchParams, flightSearchQuery, timeNames, validFlightSearch } from "@/lib/flight-quotes";
import { flightEstimate, flightEstimateId, suggestedFlightCities } from "@/lib/flight-estimate";
import { flightMarkup } from "@/lib/stage-store";
import { money, shortDate, toSearchParams } from "@/lib/tours";
import { intercityFlightProgram, intercityProgramUrl, matchingFlightPrograms } from "@/lib/intercity-program";
import { commonCountries, uniqueLocations } from "@/lib/locations";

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
  const markup = await flightMarkup();
  const estimate = valid ? flightEstimate(search, markup) : undefined;
  const offers = valid && !programs.length ? flightQuotes(search, markup) : [];
  const cities = uniqueLocations([...suggestedFlightCities, ...(snapshot?.programs ?? []).flatMap((program) => [program.from, program.to])]);
  const countries = uniqueLocations([...commonCountries, ...(snapshot?.programs ?? []).map(({ country }) => countryLabel(country))]);
  const cityGroup = { label: "Города", items: cities, matchCountry: true };
  const destinationGroups = [{ label: "Страны", items: countries }, cityGroup];
  const queryString = flightSearchQuery(search, agency);

  return <div className="container inner-page">
    <a className="back-link" href={agency ? `/agents/cabinet?agency=${encodeURIComponent(agency)}` : "/"}>{agency ? "Кабинет агентства" : "Главная"}</a>
    <h1>Авиабилеты</h1><p className="page-intro">Введите маршрут, чтобы рассчитать бюджет перелёта. Менеджер подберёт рейс и подтвердит стоимость после заявки.</p>
    <form className="panel search-form" method="get">
      {agency && <input type="hidden" name="agency" value={agency} />}
      <div className="search-fields">
        <LocationPicker name="from" label="Откуда" initialValue={query.get("from") ?? search.from} groups={[cityGroup]} placeholder="Город или код аэропорта" required maxLength={70} />
        <LocationPicker name="to" label="Куда" initialValue={query.get("to") ?? search.to} groups={destinationGroups} placeholder="Город или страна" required maxLength={70} />
        <label>Дата вылета<input name="date" type="date" defaultValue={query.get("date") ?? search.date} required /></label>
        <label>Обратно, если нужно<input name="returnDate" type="date" defaultValue={query.get("returnDate") ?? search.returnDate} /></label>
        <label>Время вылета<select name="time" defaultValue={search.time}>{Object.entries(timeNames).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
        <label>Пассажиры<input name="passengers" type="number" min={1} max={9} defaultValue={search.passengers} required /></label>
        <label>Класс<select name="cabin" defaultValue={search.cabin}>{Object.entries(cabinNames).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
      </div>
      <button className="button button-primary" type="submit">Рассчитать перелёт</button>
    </form>
    {!valid && <p className="form-error" role="alert">Укажите разные города, текущую или будущую дату вылета и корректную дату возвращения.</p>}
    {estimate && <section className="result-section">
      <div className="section-heading"><h2>Ориентировочная стоимость</h2><p>{shortDate(search.date)} · {cabinNames[search.cabin]}</p></div>
      <article className="panel flight-row flight-estimate">
        <div>
          <p className="line-icon"><Plane size={17} />{search.returnDate ? "Туда и обратно" : "В одну сторону"}</p>
          <h3>{search.from} → {search.to}</h3>
          <p>Туда {shortDate(search.date)}{search.returnDate ? ` · Обратно ${shortDate(search.returnDate)}` : ""} · Пассажиров: {search.passengers}</p>
          <p>{timeNames[search.time]}</p>
        </div>
        <div>
          <p className="flight-estimate-price"><strong>{money(estimate.total)}</strong><span>за всех пассажиров</span></p>
          <p>{estimate.basis}</p>
          <p>Расчётный бюджет со сбором {markup}%. Менеджер проверит рейсы, места и цену.</p>
          <a className="button button-primary" href={`/flights/${flightEstimateId}?${queryString}`}>Оставить заявку</a>
        </div>
      </article>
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
    </section>}
  </div>;
}
