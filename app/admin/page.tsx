import { desc, eq, sql } from "drizzle-orm";
import { requireChatGPTUser } from "@/app/chatgpt-auth";
import { StageAction } from "@/components/agency-controls";
import { CatalogEditor } from "@/components/catalog-editor";
import { getDb } from "@/db";
import { agencies, auditEvents, tourRequests } from "@/db/schema";
import { listOwnedAgencies } from "@/lib/agency";
import { requestStatusLabels, serviceLabels } from "@/lib/stage-data";
import { flightMarkup, isFlightManager, isSiteManager, readCatalog, siteManagersConfigured, visibleRequests } from "@/lib/stage-store";
import { money, shortDate } from "@/lib/tours";

export const dynamic = "force-dynamic";
export const metadata = { title: "Управление стендом" };

export default async function AdminPage() {
  const { userId, email } = await requireChatGPTUser("/admin");
  const flightManager = isFlightManager(email);
  const siteManager = isSiteManager(email);
  const db = getDb();
  const visibility = visibleRequests(userId, email);
  const [catalog, owned, journal, totals, uses, requests, pending] = await Promise.all([
    readCatalog(userId), listOwnedAgencies(userId), db.query.auditEvents.findMany({ where:eq(auditEvents.scope,userId), orderBy:desc(auditEvents.createdAt), limit:12 }),
    db.get<{requests:number;bookings:number;discounts:number}>(sql`SELECT (SELECT count(*) FROM tour_requests WHERE ${visibility ?? sql`1`}) AS requests,
      (SELECT count(*) FROM stage_reservations WHERE scope=${userId}) AS bookings,
      (SELECT coalesce(sum(discount),0) FROM tour_requests WHERE scope=${userId})+(SELECT coalesce(sum(discount),0) FROM stage_reservations WHERE scope=${userId}) AS discounts`),
    db.all<{reference:string;promo:string;discount:number}>(sql`SELECT reference, promo, discount FROM (
      SELECT reference, promo, discount, created_at FROM tour_requests WHERE scope=${userId} AND promo IS NOT NULL
      UNION ALL SELECT reference, promo, discount, created_at FROM stage_reservations WHERE scope=${userId} AND promo IS NOT NULL
    ) ORDER BY created_at DESC LIMIT 20`),
    db.query.tourRequests.findMany({ where: visibility,
      orderBy: desc(tourRequests.createdAt), limit: 50, columns: { reference: true, name: true, contact: true, tourName: true, service: true, destination: true, departure: true, details: true, totalByn: true, status: true } }),
    siteManager ? db.query.agencies.findMany({ where: eq(agencies.status, "pending"), orderBy: desc(agencies.createdAt), limit: 50 }) : undefined,
  ]);
  const editorCatalog = flightManager ? { ...catalog, flightMarkup: await flightMarkup(userId) } : catalog;
  const agenciesToReview = pending ?? (siteManagersConfigured() ? [] : owned.filter((item) => item.status === "pending"));
  return <div className="container inner-page"><a className="back-link" href="/agents">Кабинет агентства</a><h1>Управление стендом</h1><p className="page-intro">Тестовые настройки и проверка агентств доступны в отдельной области вашей учётной записи.</p>
    <div className="status-grid stage-stats"><div><small>Заявки</small><strong>{totals?.requests ?? 0}</strong></div><div><small>Брони</small><strong>{totals?.bookings ?? 0}</strong></div><div><small>Применённые скидки</small><strong>{money(totals?.discounts ?? 0)}</strong></div></div>
    <div className="service-layout"><CatalogEditor catalog={editorCatalog} agencyChoices={owned.map(({id,name}) => ({id,name}))} />
      <div className="stage-fields">
        <section className="panel service-copy"><h2>Заявки по услугам</h2>{requests.length ? <ul className="team-list">{requests.map((item) => {
          const contact = item.contact.includes("@") ? `mailto:${item.contact}` : `tel:${item.contact.replace(/[^+\d]/g, "")}`;
          const next = item.status === "in_progress" ? "closed" : "in_progress";
          return <li key={item.reference}>
            <strong>{item.destination || item.tourName}{item.departure && ` · ${shortDate(item.departure)}`}</strong>
            <p>{item.reference} · {serviceLabels[item.service] ?? item.tourName} · {requestStatusLabels[item.status]}</p>
            {item.details && <p>{item.details}</p>}
            <p>{item.name} · <a className="text-link" href={contact}>{item.contact}</a></p>
            {!!item.totalByn && <p>{money(item.totalByn)} предварительно</p>}
            <StageAction path="/api/admin/requests" data={{ reference: item.reference, previous: item.status, status: next }}
              label={item.status === "received" ? "Взять в работу" : item.status === "closed" ? "Вернуть в работу" : "Закрыть заявку"} soft />
          </li>;
        })}</ul> : <p>Здесь появятся доступные вам заявки.</p>}</section>
        <section className="panel service-copy"><h2>Агентства на проверке</h2>{agenciesToReview.length ? <ul className="team-list">{agenciesToReview.map((item) => <li key={item.id}>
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
