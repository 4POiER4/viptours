import { and, desc, eq, sql } from "drizzle-orm";
import { requireChatGPTUser } from "@/app/chatgpt-auth";
import { StageAction } from "@/components/agency-controls";
import { CatalogEditor } from "@/components/catalog-editor";
import { getDb } from "@/db";
import { auditEvents, tourRequests } from "@/db/schema";
import { listOwnedAgencies } from "@/lib/agency";
import { flightMarkup, isFlightManager, readCatalog } from "@/lib/stage-store";
import { money, shortDate } from "@/lib/tours";

export const dynamic = "force-dynamic";
export const metadata = { title: "Управление стендом" };

export default async function AdminPage() {
  const { userId, email } = await requireChatGPTUser("/admin");
  const flightManager = isFlightManager(email);
  const db = getDb();
  const [catalog, owned, journal, totals, uses, flightRequests] = await Promise.all([
    readCatalog(userId), listOwnedAgencies(userId), db.query.auditEvents.findMany({ where:eq(auditEvents.scope,userId), orderBy:desc(auditEvents.createdAt), limit:12 }),
    db.get<{requests:number;bookings:number;discounts:number}>(sql`SELECT (SELECT count(*) FROM tour_requests WHERE scope=${userId}) AS requests,
      (SELECT count(*) FROM stage_reservations WHERE scope=${userId}) AS bookings,
      (SELECT coalesce(sum(discount),0) FROM tour_requests WHERE scope=${userId})+(SELECT coalesce(sum(discount),0) FROM stage_reservations WHERE scope=${userId}) AS discounts`),
    db.all<{reference:string;promo:string;discount:number}>(sql`SELECT reference, promo, discount FROM (
      SELECT reference, promo, discount, created_at FROM tour_requests WHERE scope=${userId} AND promo IS NOT NULL
      UNION ALL SELECT reference, promo, discount, created_at FROM stage_reservations WHERE scope=${userId} AND promo IS NOT NULL
    ) ORDER BY created_at DESC LIMIT 20`),
    db.query.tourRequests.findMany({ where: and(flightManager ? undefined : eq(tourRequests.scope, userId), eq(tourRequests.service, "flight")),
      orderBy: desc(tourRequests.createdAt), limit: 30, columns: { reference: true, name: true, contact: true, destination: true, departure: true, details: true, totalByn: true } }),
  ]);
  const editorCatalog = flightManager ? { ...catalog, flightMarkup: await flightMarkup(userId) } : catalog;
  return <div className="container inner-page"><a className="back-link" href="/agents">Кабинет агентства</a><h1>Управление стендом</h1><p className="page-intro">Тестовые настройки и проверка агентств доступны в отдельной области вашей учётной записи.</p>
    <div className="status-grid stage-stats"><div><small>Заявки</small><strong>{totals?.requests ?? 0}</strong></div><div><small>Брони</small><strong>{totals?.bookings ?? 0}</strong></div><div><small>Применённые скидки</small><strong>{money(totals?.discounts ?? 0)}</strong></div></div>
    <div className="service-layout"><CatalogEditor catalog={editorCatalog} agencyChoices={owned.map(({id,name}) => ({id,name}))} />
      <div className="stage-fields">
        <section className="panel service-copy"><h2>Заявки на авиабилеты</h2>{flightRequests.length ? <ul className="team-list">{flightRequests.map((item) => <li key={item.reference}>
          <strong>{item.destination} · {shortDate(item.departure)}</strong>
          <p>{item.reference} · {item.details}</p><p>{item.name} · <a className="text-link" href={`tel:${item.contact.replace(/[^+\d]/g, "")}`}>{item.contact}</a></p>
          <p>{item.totalByn ? `${money(item.totalByn)} предварительно` : "Цена по запросу"}</p>
        </li>)}</ul> : <p>Здесь появятся тестовые заявки на перелёт из вашей учётной записи.</p>}</section>
        <section className="panel service-copy"><h2>Агентства на проверке</h2>{owned.filter((item) => item.status === "pending").length ? <ul className="team-list">{owned.filter((item) => item.status === "pending").map((item) => <li key={item.id}>
          <strong>{item.name} · УНП {item.unp}</strong><p>{item.contactName}</p>
          {item.document && <a className="text-link" href={`/api/agency/document/${item.id}`}>Скачать тестовый договор</a>}
          <div className="order-actions"><StageAction path="/api/agency" data={{ action:"review",id:item.id,status:"approved" }} label="Активировать" /><StageAction path="/api/agency" data={{ action:"review",id:item.id,status:"declined" }} label="Отклонить" soft /></div>
        </li>)}</ul> : <p>Поступивших заявок на подключение пока нет.</p>}</section>
        <section className="panel service-copy"><h2>Журнал действий</h2>{journal.length ? <ul className="quote-lines">{journal.map((event) => <li key={event.id}><span>{event.event}</span><small>{new Date(event.createdAt).toLocaleDateString("ru-RU", { timeZone:"Europe/Minsk" })}</small></li>)}</ul> : <p>Действий пока нет.</p>}</section>
        <section className="panel service-copy"><h2>Применения промокодов</h2>{uses.length ? <ul className="quote-lines">{uses.map((item) => <li key={item.reference}><span>{item.promo} · {item.reference}</span><strong>{money(item.discount)}</strong></li>)}</ul> : <p>Промокоды ещё не применялись.</p>}</section>
      </div>
    </div>
  </div>;
}
