import { Plane } from "lucide-react";
import { flights } from "@/lib/stage-data";
import { isDate, money, shortDate, toSearchParams } from "@/lib/tours";

export const metadata = { title: "Авиабилеты" };

export default async function FlightSearch({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = toSearchParams(await searchParams);
  const from = query.get("from") ?? "Минск";
  const to = query.get("to") ?? "Стамбул";
  const date = query.get("date") || "2027-06-14";
  const returning = query.get("returnDate") || "";
  const count = Number(query.get("passengers") ?? 1);
  const passengers = Number.isInteger(count) && count >= 1 && count <= 9 ? count : 1;
  const agency = query.get("agency") ?? "";
  const valid = isDate(date) && (!returning || isDate(returning) && returning >= date);
  const offers = valid ? flights.filter((item) => item.from === from && item.to === to) : [];

  return <div className="container inner-page">
    <a className="back-link" href={agency ? "/agents" : "/"}>{agency ? "Кабинет агентства" : "Главная"}</a>
    <h1>Авиабилеты</h1><p className="page-intro">Сравните рейсы, тарифы и багаж. На стенде доступны тестовые бронирования и оплата.</p>
    <form className="panel search-form" method="get">
      {agency && <input type="hidden" name="agency" value={agency} />}
      <div className="search-fields">
        <label>Откуда<select name="from" defaultValue={from}><option>Минск</option><option>Брест</option></select></label>
        <label>Куда<select name="to" defaultValue={to}><option>Стамбул</option><option>Тбилиси</option></select></label>
        <label>Дата вылета<input name="date" type="date" defaultValue={date} required /></label>
        <label>Обратно, если нужно<input name="returnDate" type="date" defaultValue={returning} /></label>
        <label>Пассажиры<input name="passengers" type="number" min={1} max={9} defaultValue={passengers} required /></label>
      </div>
      <button className="button button-primary" type="submit">Найти рейсы</button>
    </form>
    {!valid && <p className="form-error" role="alert">Проверьте даты вылета и возвращения.</p>}
    <section className="result-section"><div className="section-heading"><h2>Подходящие рейсы</h2><p>{valid ? shortDate(date) : "Выберите дату"}</p></div>
      {offers.length ? <div className="flight-results">{offers.map((offer) => <article className="panel flight-row" key={offer.slug}>
        <div><p className="line-icon"><Plane size={17} />{offer.number} · прямой рейс</p><h3>{offer.route}</h3><div className="flight-clock"><strong>{offer.out}</strong><span>{offer.duration}</span><strong>{offer.arrive}</strong></div></div>
        <ul className="fare-grid">{offer.fares.map((fare) => {
          const href = `/flights/${offer.slug}?${new URLSearchParams({ date, returnDate: returning, fare: fare.id, passengers: String(passengers), agency })}`;
          return <li key={fare.id}><strong>{fare.name}</strong><p>{fare.baggage}</p><p><strong>{money(fare.price * passengers * (returning ? 2 : 1))}</strong> · за всех</p><a className="button button-soft" href={href}>Выбрать тариф</a></li>;
        })}</ul>
      </article>)}</div> : <div className="panel empty-state"><Plane size={30} /><h2>Рейсы не найдены</h2><p>Попробуйте вылет из Минска или измените даты.</p></div>}
    </section>
  </div>;
}
