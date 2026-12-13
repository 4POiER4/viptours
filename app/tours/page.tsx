import type { Metadata } from "next";
import { CalendarDays, MapPin, Search, UsersRound } from "lucide-react";
import { SearchForm } from "@/components/search-form";
import { TourCard } from "@/components/tour-card";
import {readCatalog} from "@/lib/stage-store";
import { tourPlaces, tours, startingCriteria, findTours, groupSize, readCriteria, shortDate, toSearchParams } from "@/lib/tours";

export const metadata: Metadata = { title: "Поиск туров" };

export default async function ToursPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = toSearchParams(await searchParams);
  const agency = query.get("agency") ?? undefined;
  const items=(await readCatalog()).packages ?? tours;
  const {countries}=tourPlaces(items);
  const criteria = query.size ? readCriteria(query,items) : { ...startingCriteria(items), format: "any" as const, country: "any" as const, minNights: 0, maxNights: 14, budget: 0 };
  const editing = query.get("edit") === "1" || !query.has("format");
  const validDates = criteria.from <= criteria.to;
  const offers = validDates ? findTours(criteria,items) : [];
  const country = countries.find((item) => item.value === criteria.country)?.label;

  return (
    <div className="container inner-page">
      <a className="back-link" href={agency ? `/agents/cabinet?agency=${encodeURIComponent(agency)}` : "/"}>{agency ? "Кабинет агентства" : "Главная"}</a>
      <h1>{editing ? "Поиск туров" : "По вашим параметрам"}</h1>
      <p className="page-intro">{agency ? "Выберите предложение, проверьте цену и оформите тестовую бронь." : "Выберите предложение и оставьте тестовую заявку на конкретный тур."}</p>
      {!editing && <div className="search-summary">
        <span><MapPin size={17} />{criteria.city} · {criteria.destination ? `${criteria.destination}, ${country}` : country}</span>
        {validDates && <span><CalendarDays size={17} />{shortDate(criteria.from)} — {shortDate(criteria.to)}</span>}
        <span><UsersRound size={17} />{groupSize(criteria.adults, criteria.children)}</span>
      </div>}
      <SearchForm items={items} criteria={criteria} agency={agency} />
      {!validDates && <p className="form-error" role="alert">Конец периода вылета должен быть в тот же день или позже начала.</p>}
      {offers.length ? <section className="result-section" aria-labelledby="offers">
        <div className="section-heading"><h2 id="offers">Подходящие туры</h2><p>{offers.length} · демо-предложения</p></div>
        <div className="tour-grid">
          {offers.map((tour) => <TourCard key={tour.slug} tour={tour} adults={criteria.adults} childCount={criteria.children} criteria={criteria} agency={agency} />)}
        </div>
      </section> : <section className="empty-state panel">
        <Search size={30} />
        <h2>Подходящих туров пока нет</h2>
        <p>Попробуйте расширить период вылета, изменить направление или убрать ограничение по бюджету.</p>
        <a className="button button-soft" href={agency ? `/tours?agency=${encodeURIComponent(agency)}` : "/tours"}>Сбросить параметры</a>
      </section>}
    </div>
  );
}
