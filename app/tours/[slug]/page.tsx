import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CalendarDays, Check, Clock3, MapPin, UsersRound } from "lucide-react";
import { RequestForm } from "@/components/request-form";
import { BookingForm } from "@/components/booking-form";
import { activeAgency, visitScope, readCatalog } from "@/lib/stage-store";
import { duration, getTour, groupSize, money, readCriteria, shortDate, toSearchParams, totalPrice } from "@/lib/tours";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const tour = getTour((await params).slug,(await readCatalog()).packages);
  return { title: tour?.name ?? "Тур" };
}

export default async function TourPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const tour = getTour((await params).slug,(await readCatalog()).packages);
  if (!tour) notFound();
  const query = toSearchParams(await searchParams);
  const agencyId = query.get("agency");
  const agency = agencyId ? await activeAgency(await visitScope(), agencyId) : undefined;
  if (agencyId && !agency) notFound();
  const { adults, children } = readCriteria(query);
  const price = totalPrice(tour, adults, children);
  const previous = query.has("format") || agency ? `/tours?${query}` : "/tours";

  return (
    <div className="container inner-page">
      <a href={previous} className="back-link">К списку туров</a>
      <div className="offer-layout">
        <article className="offer-content">
          <div className="offer-photo">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={tour.image} alt={tour.imageAlt} width={730} height={410} fetchPriority="high" />
          </div>
          <p className="line-icon"><MapPin size={18} />{tour.place}</p>
          <h1>{tour.name}</h1>
          <p className="offer-summary">{tour.summary}</p>
          {tour.hotel && <p className="page-intro">{tour.hotel}{tour.rating!==undefined&&" · рейтинг "+tour.rating.toLocaleString("ru-RU")+" / 5"}</p>}
          <div className="search-summary">
            <span><CalendarDays size={17} />{shortDate(tour.departure)}</span>
            <span><Clock3 size={17} />{duration(tour.nights)}</span>
            <span><UsersRound size={17} />{groupSize(adults, children)}</span>
          </div>
          <section className="included panel">
            <h2>Что входит</h2>
            <ul>{tour.included.map((item) => <li key={item}><Check size={18} />{item}</li>)}</ul>
          </section>
        </article>
        {agency ? <BookingForm kind="tour" offer={tour.slug} dates={[{ date: tour.departure }]} fares={[{ id: "", label: "Пакетный тур", price: tour.price, childPrice: tour.childPrice }]} agencyId={agency.id} initialParticipants={adults + children} initialChildren={children} /> : <aside className="request-panel panel" aria-label="Заявка на выбранный тур">
          <p className="line-icon"><MapPin size={17} />Из г. {tour.city}</p>
          <p className="offer-price">{money(price)}</p>
          <p className="muted">За поездку · демонстрационная цена</p>
          <RequestForm expectedDate={tour.departure} expectedTotal={price} tourSlug={tour.slug} adults={adults} childCount={children} />
        </aside>}
      </div>
    </div>
  );
}
