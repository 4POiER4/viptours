import { notFound, redirect } from "next/navigation";
import { HotelRequestForm } from "@/components/hotel-request-form";
import { defaultHotelSearch, hotelMeals, hotelQuote, hotelRequestSlug, hotelSearchParams, hotelSearchQuery, hotels, matchesHotel, validHotelSearch } from "@/lib/hotels";
import { activeAgency, readCatalog, visitScope } from "@/lib/stage-store";
import { duration, groupSize, money, shortDate, toSearchParams } from "@/lib/tours";

export const metadata = { title: "Проживание" };
export const dynamic = "force-dynamic";

export default async function HotelDetails({ params, searchParams }: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug } = await params;
  const catalog = await readCatalog();
  const hotel = (catalog.properties ?? hotels).find((item) => item.slug === slug);
  if (!hotel && slug !== hotelRequestSlug) notFound();

  const query = toSearchParams(await searchParams);
  const parsed = hotelSearchParams(query, defaultHotelSearch(hotel?.city));
  if (!parsed.success) redirect("/hotels");
  const search = parsed.data;
  const agency = query.get("agency") ?? "";
  const back = `/hotels?${hotelSearchQuery(search, agency)}`;
  if (!validHotelSearch(search) || (hotel ? !matchesHotel(hotel, search) : !search.place)) redirect(back);
  const scope = await visitScope();
  if (agency && !await activeAgency(scope, agency)) notFound();

  const nightly = hotel ? catalog.hotelPrices?.[hotel.slug] ?? hotel.price : 0;
  const quote = hotelQuote(search, nightly);

  return <div className="container inner-page">
    <a className="back-link" href={back}>К подбору отелей</a>
    <div className="offer-layout">
      <article className="offer-content">
        {hotel && <div className="offer-photo"><img src={hotel.image} alt={hotel.imageAlt} width={730} height={410} /></div>}
        <h1>{hotel?.name ?? "Подбор отеля"}</h1>
        <p className="page-intro">{hotel ? `${hotel.city}, ${hotel.country} · Демонстрационный отель` : search.place}</p>
        <section className="panel included">
          <h2>Проживание</h2>
          <p>{shortDate(search.checkIn)} — {shortDate(search.checkOut)} · {duration(quote.nights)}</p>
          <p>{groupSize(search.adults, search.children)} · Номеров {quote.rooms}</p>
          {hotel && <ul>{hotel.amenities.map((amenity) => <li key={amenity}>{amenity}</li>)}</ul>}
          {hotel && <p>{hotelMeals[hotel.meal]} · {money(nightly)} за номер в сутки</p>}
          <p className="price-line"><span>За весь период проживания</span><strong>{hotel ? money(quote.total) : "Цена по запросу"}</strong></p>
        </section>
      </article>
      <HotelRequestForm search={search} offer={slug} expectedTotal={quote.total} agencyId={agency || undefined} />
    </div>
  </div>;
}
