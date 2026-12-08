import { notFound, redirect } from "next/navigation";
import { FlightRequestForm } from "@/components/flight-request-form";
import { cabinNames, defaultFlightSearch, flightQuotes, flightRequestDetails, flightSearchParams, flightSearchQuery, validFlightSearch } from "@/lib/flight-quotes";
import { flights } from "@/lib/stage-data";
import { activeAgency, flightMarkup, visitScope } from "@/lib/stage-store";
import { money, shortDate, toSearchParams } from "@/lib/tours";

export const dynamic = "force-dynamic";

export default async function FlightRequest({params,searchParams}: {params:Promise<{slug:string}>;searchParams:Promise<Record<string,string|string[]|undefined>>}) {
  const { slug } = await params;
  const query = toSearchParams(await searchParams);
  const legacy = flights.find((item) => item.slug === slug);
  const parsed = flightSearchParams(query, legacy ? { ...defaultFlightSearch, from: legacy.from, to: legacy.to } : undefined);
  if (!parsed.success || !validFlightSearch(parsed.data)) notFound();
  const search = parsed.data;
  const scope = await visitScope();
  const agencyId = query.get("agency");
  const agency = agencyId ? await activeAgency(scope, agencyId) : undefined;
  if (agencyId && !agency) notFound();
  const quote = slug === "request" ? undefined : flightQuotes(search, await flightMarkup(scope)).find((item) => item.id === slug);
  const back = `/flights?${flightSearchQuery(search, agency?.id ?? "")}`;
  if (slug !== "request" && !quote) redirect(back);

  return <div className="container inner-page"><a className="back-link" href={back}>К результатам поиска</a><div className="offer-layout">
    <article className="offer-content"><div className="offer-photo"><img src="/images/flight.webp" alt="Крыло самолёта над облаками" width={730} height={410} /></div>
      <h1>{search.from} → {search.to}</h1><p className="page-intro">{shortDate(search.date)} · {cabinNames[search.cabin]}</p>
      <section className="panel included"><h2>Ваш перелёт</h2><p>{flightRequestDetails(search, quote)}</p>
        {quote && <p className="price-line"><span>Предварительно за всех, с сервисным сбором</span><strong>{money(quote.total)}</strong></p>}
        <p>Менеджер проверит рейс и наличие мест, затем согласует итоговую стоимость по телефону.</p>
      </section>
    </article>
    <FlightRequestForm search={search} offer={quote?.id} expectedTotal={quote?.total} agencyId={agency?.id} />
  </div></div>;
}
