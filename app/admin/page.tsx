import { desc, eq, sql } from "drizzle-orm";
import { CommissionForm, StageAction } from "@/components/agency-controls";
import { getDb } from "@/db";
import { agencies, auditEvents, reservations, tourRequests } from "@/db/schema";
import { agencyDocumentKeys } from "@/lib/agency";
import { bookingLabels, paymentLabels } from "@/lib/reservations";
import { requireRole } from "@/lib/site-auth";
import { requestStatusLabels, serviceLabels } from "@/lib/stage-data";
import { money, shortDate } from "@/lib/tours";

export const dynamic = "force-dynamic";
export const metadata = { title: "Управление сайтом" };

type PageQuery = Record<string,string|undefined>;
function listPage(value?:string) {
  return typeof value === "string" && /^[1-9]\d{0,5}$/.test(value) ? Number(value) : 1;
}
function Pager({page,field,more}:{page:number;field:string;more:boolean}) {
  if (!more && page === 1) return null;
  const href = (value:number) => `/admin?${field}=${value}#${field}`;
  return <nav className="order-actions">
    {page > 1 && <a className="text-link" href={href(page-1)}>← Назад</a>}
    <span>Страница {page}</span>
    {more && <a className="text-link" href={href(page+1)}>Далее →</a>}
  </nav>;
}

export default async function AdminPage({searchParams}:{searchParams:Promise<PageQuery>}) {
  await requireRole("admin", "/admin");
  const db = getDb();
  const query = await searchParams;
  const leadsPage = listPage(query.leads);
  const ordersPage = listPage(query.orders);
  const codesPage = listPage(query.codes);
  const logsPage = listPage(query.logs);
  const [journal, totals, uses, requests, agenciesToReview, orders, approved] = await Promise.all([
    db.query.auditEvents.findMany({ orderBy:[desc(auditEvents.createdAt),auditEvents.id], limit:13, offset:(logsPage-1)*12 }),
    db.get<{requests:number;bookings:number;discounts:number}>(sql`SELECT (SELECT count(*) FROM tour_requests) AS requests,
      (SELECT count(*) FROM stage_reservations) AS bookings,
      (SELECT coalesce(sum(discount),0) FROM tour_requests)+(SELECT coalesce(sum(discount),0) FROM stage_reservations) AS discounts`),
    db.all<{reference:string;promo:string;discount:number;source:string;campaign:string}>(sql`SELECT reference, promo, discount, source, campaign FROM (
      SELECT reference, promo, discount, source, campaign, created_at FROM tour_requests WHERE promo IS NOT NULL
      UNION ALL SELECT reference, promo, discount, source, campaign, created_at FROM stage_reservations WHERE promo IS NOT NULL
    ) ORDER BY created_at DESC, reference LIMIT 21 OFFSET ${(codesPage-1)*20}`),
    db.query.tourRequests.findMany({
      orderBy: [desc(tourRequests.createdAt),tourRequests.reference], limit: 51, offset:(leadsPage-1)*50, columns: { source:true, campaign:true, dialog:true, adults:true, children:true, discount:true, reference: true, name: true, contact: true, tourName: true, service: true, destination: true, departure: true, details: true, totalByn: true, status: true } }),
    db.query.agencies.findMany({ where: eq(agencies.status, "pending"), orderBy: desc(agencies.createdAt), limit: 50 }),
    db.query.reservations.findMany({ columns: { token: true, reference: true, name: true, status: true, payment: true, dueAt: true },
      orderBy: [desc(reservations.updatedAt),reservations.reference], limit: 31, offset:(ordersPage-1)*30 }),
    db.query.agencies.findMany({ where:eq(agencies.status,"approved"),orderBy:agencies.name }),
  ]);
  return <div className="container inner-page"><a className="back-link" href="/">Вернуться на сайт</a>
    <div className="agency-heading"><h1>Управление сайтом</h1>
      <form method="post" action="/api/auth/logout?area=admin"><button className="button button-outline" type="submit">Выйти</button></form>
    </div>
    <div className="order-actions"><a className="button button-primary" href="/admin/crm">CRM VIP TOURS</a><a className="button button-outline" href="/admin/content">Редактор контента</a><a className="button button-outline" href="#agency-review">Проверить агентства</a><a className="button button-outline" href="/admin/reports">Отчёты и источники</a><a className="button button-outline" href="#commissions">Комиссии</a><a className="button button-outline" href="/admin/staff">Доступ сотрудников</a><a className="button button-outline" href="/admin/messages">Диалоги</a><a className="button button-outline" href="/admin/history">История публикаций</a></div>
    <div className="status-grid stage-stats"><div><small>Заявки</small><strong>{totals?.requests ?? 0}</strong></div><div><small>Брони</small><strong>{totals?.bookings ?? 0}</strong></div><div><small>Применённые скидки</small><strong>{money(totals?.discounts ?? 0)}</strong></div></div>
    <div className="service-layout">
      <div className="stage-fields">
        <section id="leads" className="panel service-copy"><h2>Заявки по услугам</h2><Pager field="leads" page={leadsPage} more={requests.length>50} />{requests.length ? <ul className="team-list">{requests.slice(0,50).map((item) => {
          const contact = item.contact.includes("@") ? `mailto:${item.contact}` : `tel:${item.contact.replace(/[^+\d]/g, "")}`;
          const next = item.status === "in_progress" ? "closed" : "in_progress";
          return <li key={item.reference}>
            <strong>{item.destination && ["tour","bus","hotel"].includes(item.service) ? item.tourName+" · "+item.destination : item.destination || item.tourName}{item.departure && ` · ${shortDate(item.departure)}`}</strong>
            <p>{item.reference} · {serviceLabels[item.service] ?? item.tourName} · {requestStatusLabels[item.status]}</p>
            <p>{item.source === "chat" ? "Помощник" : item.source === "agency" ? "Кабинет агентства" : "Сайт"}{item.campaign && ` · ${item.campaign}`}</p>
            {["bus","tour","hotel","custom"].includes(item.service) && <p>Взрослых · {item.adults}, детей · {item.children}</p>}
            {item.dialog && <details><summary>История подбора</summary><p className="dialog-log">{item.dialog}</p></details>}
            {item.details && <p>{item.details}</p>}
            <p>{item.name} · <a className="text-link" href={contact}>{item.contact}</a></p>
            {!!(item.totalByn || item.discount) && <p>{money(item.totalByn)} предварительно</p>}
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
        <section id="commissions" className="panel service-copy"><h2>Агентства и комиссии</h2>
          <p>Изменения действуют только для новых бронирований.</p>
          {approved.map(item => <details className="record-history" key={item.id}><summary>{item.name} · {item.unp}</summary>
            <p>{item.contactName} · {item.email} · {item.phone}</p>
            <div className="order-actions">{agencyDocumentKeys(item.document).map((key,i) => <a className="text-link" key={key} href={`/api/agency/document/${item.id}?file=${i}`}>{i ? `Документ ${i}` : "Договор"}</a>)}</div>
            <CommissionForm id={item.id} percent={item.commission} />
          </details>)}
        </section>
        <section id="orders" className="panel service-copy"><h2>Бронирования</h2><Pager field="orders" page={ordersPage} more={orders.length>30} />{orders.length ? <ul className="team-list">{orders.slice(0,30).map((order) => <li key={order.reference}>
          <a className="text-link" href={`/orders/${order.token}`}>{order.name} · {order.reference}</a>
          <p>{bookingLabels[order.status]} · {paymentLabels[order.payment]}{order.status === "confirmed" && ["none","unpaid","declined"].includes(order.payment) && order.dueAt ? ` · Оплата до ${shortDate(order.dueAt)}` : ""}</p>
        </li>)}</ul> : <p>Бронирований пока нет.</p>}</section>
        <section id="logs" className="panel service-copy"><h2>Журнал действий</h2><Pager field="logs" page={logsPage} more={journal.length>12} />{journal.length ? <ul className="quote-lines">{journal.slice(0,12).map((event) => <li key={event.id}><span>{event.event}</span><small>{new Date(event.createdAt).toLocaleDateString("ru-RU", { timeZone:"Europe/Minsk" })}</small></li>)}</ul> : <p>Действий пока нет.</p>}</section>
        <section id="codes" className="panel service-copy"><h2>Применения промокодов</h2><Pager field="codes" page={codesPage} more={uses.length>20} />{uses.length ? <ul className="quote-lines">{uses.slice(0,20).map((item) => <li key={item.reference}><span>{item.promo} · {item.reference}<small className="agency-reference">{item.source === "chat" ? "Помощник" : item.source === "agency" ? "Агентство" : "Сайт"} {item.campaign}</small></span><strong>{money(item.discount)}</strong></li>)}</ul> : <p>Промокоды ещё не применялись.</p>}</section>
      </div>
    </div>
  </div>;
}
