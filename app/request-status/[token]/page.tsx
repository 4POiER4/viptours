import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { Thanks } from "@/components/thanks";
import { CircleCheck } from "lucide-react";
import { getDb } from "@/db";
import { auditEvents, tourRequests } from "@/db/schema";
import { duration, groupSize, money, shortDate } from "@/lib/tours";
import { activeAgency, visitScope } from "@/lib/stage-store";
import { requestStatusLabels } from "@/lib/stage-data";

export const metadata: Metadata = { title: "Статус заявки" };
export const dynamic = "force-dynamic";

export default async function RequestStatus({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[a-f0-9]{64}$/.test(token)) notFound();

  const request = await getDb().query.tourRequests.findFirst({
    where: eq(tourRequests.statusToken, token),
    columns: { createdAt:true, reference: true, tourName: true, destination: true, departure: true, nights: true, adults: true, children: true, totalByn: true, service: true, details: true, discount: true, agencyId: true, status: true },
  });
  if (!request) notFound();
  if (request.agencyId && !await activeAgency(await visitScope(), request.agencyId)) notFound();
  const history=await getDb().query.auditEvents.findMany({where:eq(auditEvents.entity,request.reference),orderBy:desc(auditEvents.createdAt)});
  const consultation = request.service === "visa" || request.service === "translation";
  const trip = ["tour", "bus", "custom", "hotel"].includes(request.service);
  const flight = request.service === "flight";
  const hotel = request.service === "hotel";

  return (
    <div className="container inner-page status-page">
      <section className="panel status-panel">
        {consultation && <Thanks />}
        <span className="success-icon"><CircleCheck size={30} /></span>
        <p className="status-label">Заявка {request.reference}</p>
        <h1>{consultation ? "Спасибо за заявку!" : "Тестовая заявка принята"}</h1>
        {consultation && <p>Наш менеджер свяжется с вами в ближайшее время.</p>}
        {flight && <p>Менеджер проверяет наличие мест и согласовывает итоговую цену по телефону. В тестовом режиме заявка сохраняется на стенде.</p>}
        {hotel && <p>Менеджер проверит наличие номеров и согласует итоговую стоимость.</p>}
        <p>Тестовая заявка сохранена. Сохраните ссылку, чтобы снова открыть её статус.</p>
        <dl>
          <div><dt>Статус</dt><dd>{requestStatusLabels[request.status]}</dd></div>
          <div><dt>{trip ? "Поездка" : "Услуга"}</dt><dd>{request.tourName}{request.destination ? ` · ${request.destination}` : ""}</dd></div>
          {request.departure && <div><dt>{flight ? "Желаемая дата вылета" : hotel ? "Заезд" : request.service === "custom" ? "Начало поездки" : "Дата выезда"}</dt><dd>{shortDate(request.departure)}{["tour", "bus", "hotel"].includes(request.service) && ` · ${duration(request.nights)}`}</dd></div>}
          {trip && <div><dt>Туристы</dt><dd>{groupSize(request.adults, request.children)}</dd></div>}
          {request.discount > 0 && <div><dt>Скидка по промокоду</dt><dd>{money(request.discount)}</dd></div>}
          {(request.totalByn > 0 || request.discount > 0) && <div><dt>Предварительная стоимость</dt><dd>{money(request.totalByn)}</dd></div>}
          {request.details && request.service !== "feedback" && <div><dt>Детали</dt><dd>{request.details}</dd></div>}
        </dl>
        <details className="record-history"><summary>История заявки</summary>
          <ul className="quote-lines">{[...history,{id:"new",event:"Заявка принята",createdAt:request.createdAt}].map(event =>
            <li key={event.id}><strong>{event.event.replace(request.reference+" · ","")}</strong><small>{new Date(event.createdAt).toLocaleString("ru-RU",{timeZone:"Europe/Minsk"})}</small></li>)}</ul>
        </details>
        {request.agencyId ? <a className="button button-primary" href={`/agents/orders?agency=${request.agencyId}`}>К заказам агентства</a> : <a className="button button-primary" href="/">Вернуться к подбору</a>}
      </section>
    </div>
  );
}
