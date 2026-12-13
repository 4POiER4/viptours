import { notFound } from "next/navigation";
import { activeAgency, visitScope, readCatalog } from "@/lib/stage-store";
import { busTours } from "@/lib/stage-data";
import { BookingForm } from "@/components/booking-form";
import { RequestForm } from "@/components/request-form";
import { money, shortDate } from "@/lib/tours";

export default async function BusOffer({params,searchParams}: {params: Promise<{slug:string}>;searchParams: Promise<{agency?:string;adults?:string}>}) {
  const slug = (await params).slug;
  const item = ((await readCatalog()).busTrips ?? busTours).find((entry) => entry.slug === slug);
  if (!item) notFound();
  const {agency:agencyId, adults:rawAdults} = await searchParams;
  const adults = typeof rawAdults === "string" && /^[1-6]$/.test(rawAdults) ? Number(rawAdults) : 1;
  const agency = typeof agencyId === "string" ? await activeAgency(await visitScope(), agencyId) : undefined;
  if (agencyId && !agency) notFound();
  return <div className="container inner-page">
    <a className="back-link" href={agency ? `/bus-tours?agency=${agency.id}` : "/bus-tours"}>К автобусным турам</a>
    <div className="offer-layout"><article className="offer-content">
      <div className="offer-photo"><img src={item.photo} alt={item.country} width={730} height={410} /></div>
      <h1>{item.name}</h1><p className="page-intro">{item.route} · {shortDate(item.date)} · {item.days} дн.</p>
      <section className="included panel"><h2>Программа</h2><ul>{item.itinerary.map((event) => <li key={event}>{event}</li>)}</ul></section>
      <section className="included panel"><h2>Условия</h2><p className="page-intro">{item.includes}</p></section>
    </article>
    {agency ? <BookingForm kind="bus" offer={item.slug} dates={[{ date: item.date }]} fares={[{ id: "", label: "Автобусный тур", price: item.price }]} agencyId={agency.id} />
      : <aside className="request-panel panel"><p className="offer-price">{money(item.price * adults)} · чел. {adults}</p><RequestForm expectedDate={item.date} expectedTotal={item.price*adults} tourSlug={item.slug} service="bus" adults={adults} childCount={0} /></aside>}
    </div>
  </div>;
}
