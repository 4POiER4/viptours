import { notFound } from "next/navigation";
import { BookingForm } from "@/components/booking-form";
import { remainingSeats } from "@/lib/reservations";
import { catalogExcursions, minskDate } from "@/lib/stage-data";
import { activeAgency, readCatalog, visitScope } from "@/lib/stage-store";

export default async function Excursion({params,searchParams}: {params:Promise<{slug:string}>; searchParams:Promise<{agency?:string}>}) {
  const slug = (await params).slug;
  const item = catalogExcursions(await readCatalog()).find((entry) => entry.slug === slug);
  if (!item) notFound();
  const scope = await visitScope();
  const { agency: agencyId } = await searchParams;
  const agency = typeof agencyId === "string" ? await activeAgency(scope, agencyId) : undefined;
  if (agencyId && !agency) notFound();
  const dates = await Promise.all(item.dates.filter(date => date >= minskDate()).map(async (date) => ({
    date, seats: await remainingSeats(item.slug, date, item.seats),
  })));
  return <div className="container inner-page"><a className="back-link" href={agency ? `/excursions?agency=${agency.id}` : "/excursions"}>К экскурсиям</a>
    <div className="offer-layout"><article className="offer-content">
      <div className="offer-photo"><img src={item.photo} alt={item.route} width={730} height={410} /></div>
      <h1>{item.name}</h1><p className="page-intro">{item.route}</p>
      <section className="included panel"><h2>Программа</h2><p className="dialog-log">{item.program}</p></section>
      <section className="included panel"><h2>Место встречи</h2><p className="page-intro">{item.place}</p><p>{item.time}. Язык — {item.language.toLowerCase()}.</p></section>
    </article><BookingForm kind="excursion" offer={item.slug} dates={dates} fares={[{ id: "", label: "Экскурсия", price: item.price }]} agencyId={agency?.id} initialParticipants={1} />
    </div></div>;
}
