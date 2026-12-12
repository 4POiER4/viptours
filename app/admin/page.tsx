/* eslint-disable @next/next/no-html-link-for-pages -- The Docker preview uses full-page navigation. */
import { desc, eq, sql } from "drizzle-orm";
import { StageAction } from "@/components/agency-controls";
import { getDb } from "@/db";
import { agencies, auditEvents, reservations, tourRequests } from "@/db/schema";
import { agencyDocumentKeys } from "@/lib/agency";
import { bookingLabels, paymentLabels } from "@/lib/reservations";
import { requireRole } from "@/lib/site-auth";
import { requestStatusLabels, serviceLabels } from "@/lib/stage-data";
import { money, shortDate } from "@/lib/tours";

export const dynamic = "force-dynamic";
export const metadata = { title: "Управление сайтом" };

export default async function AdminPage() {
  await requireRole("admin", "/admin");
  const db = getDb();
  const [journal, totals, uses, requests, agenciesToReview, orders] = await Promise.all([
    db.query.auditEvents.findMany({ orderBy:desc(auditEvents.createdAt), limit:12 }),
    db.get<{requests:number;bookings:number;discounts:number}>(sql`SELECT (SELECT count(*) FROM tour_requests) AS requests,
      (SELECT count(*) FROM stage_reservations) AS bookings,
      (SELECT coalesce(sum(discount),0) FROM tour_requests)+(SELECT coalesce(sum(discount),0) FROM stage_reservations) AS discounts`),
    db.all<{reference:string;promo:string;discount:number}>(sql`SELECT reference, promo, discount FROM (
      SELECT reference, promo, discount, created_at FROM tour_requests WHERE promo IS NOT NULL
      UNION ALL SELECT reference, promo, discount, created_at FROM stage_reservations WHERE promo IS NOT NULL
    ) ORDER BY created_at DESC LIMIT 20`),
    db.query.tourRequests.findMany({
      orderBy: desc(tourRequests.createdAt), limit: 50, columns: { reference: true, name: true, contact: true, tourName: true, service: true, destination: true, departure: true, details: true, totalByn: true, status: true } }),
    db.query.agencies.findMany({ where: eq(agencies.status, "pending"), orderBy: desc(agencies.createdAt), limit: 50 }),
    db.query.reservations.findMany({ columns: { token: true, reference: true, name: true, status: true, payment: true, dueAt: true },
      orderBy: desc(reservations.updatedAt), limit: 30 }),
  ]);
  return <div className="container inner-page"><a className="back-link" href="/">Вернуться на сайт</a>
    <div className="agency-heading"><h1>Управление сайтом</h1>
      <form method="post" action="/api/auth/logout?area=admin"><button className="button button-outline" type="submit">Выйти</button></form>
    </div>
    <div className="order-actions"><a className="button button-primary" href="/admin/content">Редактор контента</a><a className="button button-outline" href="#agency-review">Проверить агентства</a></div>
    <div className="status-grid stage-stats"><div><small>Заявки</small><strong>{totals?.requests ?? 0}</strong></div><div><small>Брони</small><strong>{totals?.bookings ?? 0}</strong></div><div><small>Применённые скидки</small><strong>{money(totals?.discounts ?? 0)}</strong></div></div>
    <div className="service-layout">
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
      </div>
      <div className="stage-fields">
        <section className="panel service-copy" id="agency-review"><h2>Агентства на проверке</h2>{agenciesToReview.length ? <ul className="team-list">{agenciesToReview.map((item) => <li key={item.id}>
          <strong>{item.name} · УНП {item.unp}</strong><p>{item.contactName} · {item.email} · {item.phone}</p>
          <div className="order-actions">{agencyDocumentKeys(item.document).map((key, index) => <a className="text-link" key={key} href={`/api/agency/document/${item.id}?file=${index}`}>{index ? `Документ ${index}` : "Скачать договор"}</a>)}</div>
          <div className="order-actions"><StageAction path="/api/agency" data={{ action:"review",id:item.id,status:"approved" }} label="Активировать" /><StageAction path="/api/agency" data={{ action:"review",id:item.id,status:"declined" }} label="Отклонить" soft /></div>
        </li>)}</ul> : <p>Поступивших заявок на подключение пока нет.</p>}</section>
        <section className="panel service-copy"><h2>Бронирования</h2>{orders.length ? <ul className="team-list">{orders.map((order) => <li key={order.reference}>
          <a className="text-link" href={`/orders/${order.token}`}>{order.name} · {order.reference}</a>
          <p>{bookingLabels[order.status]} · {paymentLabels[order.payment]}{order.dueAt ? ` · Оплата до ${shortDate(order.dueAt)}` : ""}</p>
        </li>)}</ul> : <p>Бронирований пока нет.</p>}</section>
        <section className="panel service-copy"><h2>Журнал действий</h2>{journal.length ? <ul className="quote-lines">{journal.map((event) => <li key={event.id}><span>{event.event}</span><small>{new Date(event.createdAt).toLocaleDateString("ru-RU", { timeZone:"Europe/Minsk" })}</small></li>)}</ul> : <p>Действий пока нет.</p>}</section>
        <section className="panel service-copy"><h2>Применения промокодов</h2>{uses.length ? <ul className="quote-lines">{uses.map((item) => <li key={item.reference}><span>{item.promo} · {item.reference}</span><strong>{money(item.discount)}</strong></li>)}</ul> : <p>Промокоды ещё не применялись.</p>}</section>
      </div>
    </div>
  </div>;
}
