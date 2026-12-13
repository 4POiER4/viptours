import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { requireRole } from "@/lib/site-auth";
import { isDate, money } from "@/lib/tours";
import { serviceLabels } from "@/lib/stage-data";

export const dynamic = "force-dynamic";
export const metadata = { title:"Отчёты и источники" };

export default async function Reports({searchParams}:{searchParams:Promise<{from?:string;to?:string}>}) {
  const user = await requireRole("admin","/admin/reports");
  const query = await searchParams;
  const from = typeof query.from === "string" && isDate(query.from) ? query.from : "";
  const to = typeof query.to === "string" && isDate(query.to) ? query.to : "";
  const db = getDb();
  const events = sql`WITH events AS (
    SELECT source,campaign,service,created_at,promo,discount,1 AS lead,0 AS paid,0 AS fee,0 AS refunded FROM tour_requests
    UNION ALL SELECT source,campaign,kind,created_at,promo,discount,0,
      CASE WHEN payment IN ('paid','refund_requested') THEN price ELSE 0 END,
      CASE WHEN payment='paid' AND agency_id IS NOT NULL THEN ROUND(price * commission / 100.0,2) ELSE 0 END,
      CASE WHEN payment='refunded' THEN price ELSE 0 END FROM stage_reservations
    ), period AS (SELECT * FROM events WHERE date(created_at,'+3 hours') BETWEEN ${from || "0001-01-01"} AND ${to || "9999-12-31"})`;
  const [groups,promos] = await Promise.all([
    db.all<{source:string;campaign:string;service:string;leads:number;orders:number;paid:number;fee:number;refunded:number}>(sql`${events}
      SELECT source,campaign,service,sum(lead) leads,count(*)-sum(lead) orders,sum(paid) paid,sum(fee) fee,sum(refunded) refunded
      FROM period GROUP BY source,campaign,service ORDER BY count(*) DESC`),
    db.all<{promo:string;uses:number;amount:number}>(sql`${events} SELECT promo,count(*) uses,sum(discount) amount FROM period
      WHERE promo IS NOT NULL GROUP BY promo ORDER BY amount DESC`),
  ]);
  const total = (key:"leads"|"orders"|"paid"|"fee"|"refunded") => groups.reduce((sum,row) => sum + row[key],0);
  return <div className="container inner-page">{user.role==="admin" ? <a className="back-link" href="/admin">Управление сайтом</a> : <form className="order-actions" method="post" action="/api/auth/logout?area=admin"><strong>{user.email}</strong><button className="button button-outline">Выйти</button></form>}
    <h1>Отчёты и источники</h1>
    <p className="page-intro">По дате создания заказа, время Минска. Суммы учитывают текущий статус оплаты.</p>
    <form className="order-actions" method="get">
      <label>С<input type="date" name="from" defaultValue={from} /></label>
      <label>По<input type="date" name="to" defaultValue={to} /></label>
      <button className="button button-primary">Показать</button><a className="text-link" href="/admin/reports">За всё время</a>
    </form>
    {from && to && from > to ? <p role="alert">Проверьте даты отчёта.</p> : <>
      <div className="status-grid stage-stats">
        <div><small>Оплачено</small><strong>{money(total("paid"))}</strong></div>
        <div><small>Возвращено</small><strong>{money(total("refunded"))}</strong></div>
        <div><small>Комиссии</small><strong>{money(total("fee"))}</strong></div>
      </div>
      <div className="service-layout">
        <section className="panel service-copy"><h2>Заявки и брони</h2>
          <p>Заявок · {total("leads")} / Броней · {total("orders")}</p>
          <ul className="team-list">{groups.map(row => <li key={JSON.stringify([row.service,row.source,row.campaign])}>
            <strong>{serviceLabels[row.service]} · {row.source === "chat" ? "Помощник" : row.source === "agency" ? "Агентства" : "Сайт"}</strong>
            {row.campaign && <p>{row.campaign}</p>}
            <p>Заявок · {row.leads} / Броней · {row.orders} / Оплачено · {money(row.paid)}</p>
          </li>)}</ul>
        </section>
        <section className="panel service-copy"><h2>Промокоды</h2><p>Все применения, включая отменённые брони.</p>
          <ul className="quote-lines">{promos.map(row => <li key={row.promo}><span>{row.promo} × {row.uses}</span><strong>{money(row.amount)}</strong></li>)}</ul>
        </section>
      </div>
    </>}
  </div>;
}
