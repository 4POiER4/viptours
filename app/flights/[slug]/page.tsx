import { notFound, redirect } from "next/navigation";
import { FlightRequestForm } from "@/components/flight-request-form";
import { cabinNames, defaultFlightSearch, flightQuotes, flightRequestDetails, flightSearchParams, flightSearchQuery, validFlightSearch } from "@/lib/flight-quotes";
import { flightEstimate, flightEstimateId, flightEstimateMarkup } from "@/lib/flight-estimate";
import { flights } from "@/lib/stage-data";
import { activeAgency, flightMarkup, visitScope } from "@/lib/stage-store";
import { money, shortDate, toSearchParams } from "@/lib/tours";
import { intercityFlightProgram, intercityProgramUrl, matchingFlightPrograms, programOfferPrefix } from "@/lib/intercity-program";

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
  const isProgram = slug.startsWith(programOfferPrefix);
  const program = isProgram ? matchingFlightPrograms(await intercityFlightProgram(), search).find((item) => item.id === slug) : undefined;
  const selectedSearch = program ? { ...search, from: program.from, to: program.to } : search;
  const estimate = slug === flightEstimateId ? flightEstimate(search) : undefined;
  const quote = slug === "request" || isProgram || estimate ? undefined : flightQuotes(search, await flightMarkup(scope)).find((item) => item.id === slug);
  const back = `/flights?${flightSearchQuery(search, agency?.id ?? "")}`;
  if (slug !== "request" && !quote && !isProgram && !estimate) redirect(back);

  return <div className="container inner-page"><a className="back-link" href={back}>К результатам поиска</a><div className="offer-layout">
    <article className="offer-content"><div className="offer-photo"><img src="/images/flight.webp" alt="Крыло самолёта над облаками" width={730} height={410} /></div>
      <h1>{selectedSearch.from} → {selectedSearch.to}</h1><p className="page-intro">{shortDate(search.date)} · {cabinNames[search.cabin]}</p>
      <section className="panel included"><h2>Параметры заявки</h2><p>{flightRequestDetails(search, quote)}</p>
        {program && <p>{program.carrier} · {program.period}. <a className="text-link" href={intercityProgramUrl}>Полётная программа ИНТЕРСИТИ</a></p>}
        {program && <p><strong>Цена по запросу</strong></p>}
        {isProgram && !program && <p>Эта запись полётной программы сейчас недоступна. Можно оставить заявку на указанный маршрут.</p>}
        {quote && <p className="price-line"><span>Предварительно за всех, с сервисным сбором</span><strong>{money(quote.total)}</strong></p>}
        {estimate && <p className="price-line"><span>Расчётный бюджет за всех, со сбором {flightEstimateMarkup}%</span><strong>{money(estimate.total)}</strong></p>}
        {estimate && <p>{estimate.basis}</p>}
        <p>Менеджер проверит рейс и наличие мест, затем согласует итоговую стоимость по телефону.</p>
      </section>
    </article>
    <FlightRequestForm search={selectedSearch} offer={estimate ? flightEstimateId : program?.id ?? quote?.id} expectedTotal={estimate?.total ?? quote?.total} agencyId={agency?.id} />
  </div></div>;
}
