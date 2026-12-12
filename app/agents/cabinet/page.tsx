/* eslint-disable @next/next/no-html-link-for-pages -- The Docker preview uses full-page navigation. */
import { and, asc, desc, eq, inArray, isNotNull, ne } from "drizzle-orm";
import { BedDouble, BusFront, CalendarDays, ClipboardList, FileText, FolderOpen, Languages, MapPin, Plane, Route, UsersRound } from "lucide-react";
import { getDb } from "@/db";
import { reservations, tourRequests } from "@/db/schema";
import { listApprovedAgencies } from "@/lib/agency";
import { readAgencyContent } from "@/lib/agency-content-store";
import { bookingLabels } from "@/lib/reservations";
import { requireRole } from "@/lib/site-auth";
import { activeAgency } from "@/lib/stage-store";
import { money, shortDate } from "@/lib/tours";
import { requestStatusLabels } from "@/lib/stage-data";

export const dynamic = "force-dynamic";
export const metadata = { title: "Кабинет турагента" };

const workspace = [
  ["/agents/orders", "Мои заказы", ClipboardList], ["/agents/selections", "Подборки", FolderOpen],
  ["/agents/finance", "Документы и финансы", FileText], ["/agents/team", "Сотрудники", UsersRound],
] as const;

const services = [
  ["/tours", "Пакетные туры", MapPin], ["/bus-tours", "Автобусные туры", BusFront], ["/flights", "Авиабилеты", Plane],
  ["/hotels", "Отели", BedDouble], ["/excursions", "Экскурсии", CalendarDays], ["/visas", "Визы", FileText],
  ["/translations", "Переводы", Languages], ["/custom-travel", "Индивидуальный маршрут", Route],
] as const;

export default async function Cabinet({ searchParams }: { searchParams: Promise<{ agency?: string }> }) {
  const query = await searchParams;
  const selected = typeof query.agency === "string" && /^[a-f0-9-]{36}$/.test(query.agency) ? query.agency : "";
  const user = await requireRole("agent", `/agents/cabinet${selected ? `?agency=${selected}` : ""}`);
  const [agency, available, { content }] = await Promise.all([activeAgency(user.userId, selected || undefined), listApprovedAgencies(user.userId), readAgencyContent()]);
  if (!agency) return <div className="container inner-page"><h1>Кабинет недоступен</h1><p className="page-intro">Проверьте статус агентства или выберите другое агентство.</p>
    <div className="order-actions"><a className="button button-outline" href={available.length ? "/agents/cabinet" : "/agents"}>Вернуться</a>
    <form method="post" action="/api/auth/logout"><button className="button button-primary" type="submit">Выйти</button></form></div></div>;
  const db = getDb();
  const [requests, notifications, payments] = await Promise.all([
    db.query.tourRequests.findMany({ where: and(eq(tourRequests.agencyId, agency.id), ne(tourRequests.status, "closed")),
      columns: { reference: true, statusToken: true, tourName: true, status: true }, orderBy: desc(tourRequests.createdAt), limit: 6 }),
    db.query.reservations.findMany({ where: and(eq(reservations.agencyId, agency.id), inArray(reservations.status, ["pending", "price_changed", "confirmed", "rejected"])),
      columns: { token: true, name: true, status: true, reference: true }, orderBy: desc(reservations.updatedAt), limit: 6 }),
    db.query.reservations.findMany({ where: and(eq(reservations.agencyId, agency.id), eq(reservations.status, "confirmed"),
      ne(reservations.payment, "paid"), isNotNull(reservations.dueAt)), columns: { token: true, name: true, dueAt: true, price: true },
      orderBy: asc(reservations.dueAt), limit: 6 }),
  ]);
  const suffix = `?agency=${agency.id}`;
  const news = content.items.filter((item) => item.published).slice(0, 3);

  return <div className="container inner-page">
    <a className="back-link" href="/agents">Турагентствам</a>
    <header className="panel agency-hero">
      <div className="agency-heading"><h1>Кабинет турагента</h1>
        <form method="post" action="/api/auth/logout"><button className="button button-outline" type="submit">Выйти</button></form>
      </div>
      <p className="page-intro">{agency.name}</p>
      {available.length > 1 && <form className="order-actions" method="get">
        <label>Агентство<select name="agency" defaultValue={agency.id}>{available.map(({ id, name }) => <option value={id} key={id}>{name}</option>)}</select></label>
        <button className="button button-outline" type="submit">Открыть</button>
      </form>}
      <nav className="portal-links agency-links" aria-label="Кабинет турагента">
        {workspace.map(([path, label, Icon]) => <a key={path} href={path + suffix}><Icon size={18} aria-hidden="true" />{label}</a>)}
      </nav>
    </header>
    <div className="service-layout">
      <section className="panel service-copy"><h2>Подбор для клиента</h2>
        <nav className="portal-links agency-links" aria-label="Услуги для клиентов">
          {services.map(([path, label, Icon]) => <a key={path} href={path + suffix}><Icon size={18} aria-hidden="true" />{label}</a>)}
        </nav>
        <a className="text-link agency-promos" href={`/promotions${suffix}`}>Акции и промокоды</a>
      </section>
      <section className="panel service-copy"><h2>Активные заявки</h2>
        {requests.length ? <ul className="quote-lines">{requests.map((item) => <li key={item.reference}>
          <a className="text-link" href={`/request-status/${item.statusToken}`}>{item.tourName}<small className="agency-reference">{item.reference}</small></a>
          <small>{requestStatusLabels[item.status]}</small>
        </li>)}</ul> : <p>Активных заявок пока нет.</p>}
      </section>
      <section className="panel service-copy"><h2>Сроки оплаты</h2>
        {payments.length ? <ul className="quote-lines">{payments.map((item) => <li key={item.token}>
          <a className="text-link" href={`/orders/${item.token}`}>{item.name}</a><span>До {shortDate(item.dueAt!)} · {money(item.price)}</span>
        </li>)}</ul> : <p>Назначенных сроков оплаты пока нет.</p>}
      </section>
      <section className="panel service-copy"><h2>Уведомления по броням</h2>
        {notifications.length ? <ul className="quote-lines">{notifications.map((item) => <li key={item.reference}>
          <a className="text-link" href={`/orders/${item.token}`}>{item.name}</a><small>{bookingLabels[item.status]}</small>
        </li>)}</ul> : <p>Здесь появятся статусы бронирований.</p>}
      </section>
      <section className="panel service-copy"><h2>Новости для агентств</h2>
        {news.length ? <ul className="quote-lines">{news.map((item) => <li key={item.id}><a className="text-link" href="/agents#agency-materials">{item.title}</a></li>)}</ul> : <p>Обновлений пока нет.</p>}
      </section>
      <section className="panel service-copy"><h2>Куратор агентств</h2>
        {content.curatorContact ? <p>{content.curatorName && <>{content.curatorName}<br /></>}{content.curatorContact}</p> : <p>По вопросам работы кабинета <a className="text-link" href="/contacts">свяжитесь с VIP TOURS</a>.</p>}
      </section>
    </div>
  </div>;
}
