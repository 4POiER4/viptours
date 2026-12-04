import { notFound } from "next/navigation";
import { BookingForm } from "@/components/booking-form";
import { flights } from "@/lib/stage-data";
import { activeAgency, visitScope } from "@/lib/stage-store";
import { isDate, shortDate, toSearchParams } from "@/lib/tours";

export default async function Flight({params,searchParams}: {params:Promise<{slug:string}>;searchParams:Promise<Record<string,string|string[]|undefined>>}) {
  const slug = (await params).slug;
  const offer = flights.find((item) => item.slug === slug);
  if (!offer) notFound();
  const query = toSearchParams(await searchParams);
  const date = query.get("date") || "2027-06-14";
  const returning = query.get("returnDate") || "";
  if (!isDate(date) || returning && (!isDate(returning) || returning < date)) notFound();
  const agencyId = query.get("agency");
  const agency = agencyId ? await activeAgency(await visitScope(), agencyId) : undefined;
  const fareId = query.get("fare");
  const fares = [...offer.fares].sort((a, b) => Number(b.id === fareId) - Number(a.id === fareId)).map((item) => ({ id: item.id, label: `${item.name} · ${item.baggage}`, price: item.price * (returning ? 2 : 1) }));
  const count = Number(query.get("passengers") ?? 1);
  return <div className="container inner-page"><a className="back-link" href={agency ? `/flights?agency=${agency.id}` : "/flights"}>К рейсам</a><div className="offer-layout">
    <article className="offer-content"><div className="offer-photo"><img src="/images/flight.webp" alt="Крыло самолёта над облаками" width={730} height={410} /></div>
      <p className="line-icon">{offer.number} · {offer.duration}</p><h1>{offer.route}</h1><p className="page-intro">{shortDate(date)} · {offer.out} — {offer.arrive}</p>
      {returning && <p className="page-intro">Обратно {shortDate(returning)} · {offer.to} → {offer.from}</p>}
      <section className="panel included"><h2>Оформление на стенде</h2><p className="page-intro">После проверки тарифа откроется тестовый заказ. Оплата и выдача маршрут-квитанции проверяются на странице заказа.</p></section>
    </article>
    <BookingForm kind="flight" offer={offer.slug} dates={[{ date }]} returnDate={returning || undefined} fares={fares} agencyId={agency?.id} initialParticipants={Number.isInteger(count) && count >= 1 && count <= 9 ? count : 1} />
  </div></div>;
}
