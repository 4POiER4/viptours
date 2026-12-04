import { CalendarDays, MapPin } from "lucide-react";
import { type Criteria, duration, getTour, money, queryString, shortDate, totalPrice } from "@/lib/tours";

type Tour = NonNullable<ReturnType<typeof getTour>>;

export function TourCard({ tour, adults, childCount: children, criteria, agency }: { tour: Tour; adults: number; childCount: number; criteria?: Criteria; agency?: string }) {
  const query = criteria ? new URLSearchParams(queryString(criteria)) : new URLSearchParams({ adults: String(adults), children: String(children) });
  if (agency) query.set("agency", agency);
  const href = `/tours/${tour.slug}?${query}`;
  return (
    <article className="tour-card">
      <div className="tour-image">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={tour.image} alt={tour.imageAlt} width={480} height={270} loading="lazy" />
        <span>{tour.tag}</span>
      </div>
      <div className="tour-body">
        <p className="line-icon"><MapPin size={16} />{tour.place}</p>
        <h3><a href={href}>{tour.name}</a></h3>
        {tour.hotel && <p className="line-icon">{tour.hotel} · {tour.rating?.toLocaleString("ru-RU")} / 5</p>}
        <p className="line-icon"><CalendarDays size={16} />{shortDate(tour.departure)} · {duration(tour.nights)} · из г. {tour.city}</p>
        <div className="tour-bottom">
          <div><small>За поездку</small><strong>{money(totalPrice(tour, adults, children))}</strong></div>
          <a className="button button-soft" href={href}>Открыть тур<span className="sr-only"> «{tour.name}»</span></a>
        </div>
      </div>
    </article>
  );
}
