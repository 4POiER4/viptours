import { and, desc, eq, gte,lt } from "drizzle-orm";
import { notFound } from "next/navigation";
import { MemberForm, SelectionForm, StageAction } from "@/components/agency-controls";
import { getDb } from "@/db";
import { agencyMembers, reservations, selections, tourRequests } from "@/db/schema";
import { documentLabels,bookingLabels, paymentLabels } from "@/lib/reservations";
import { activeAgency, readCatalog } from "@/lib/stage-store";
import { requireRole } from "@/lib/site-auth";
import { agencyDocumentKeys } from "@/lib/agency";
import { busTours, catalogExcursions, flights, requestStatusLabels, serviceLabels } from "@/lib/stage-data";
import { hotels } from "@/lib/hotels";
import { isDate,money, shortDate, tours } from "@/lib/tours";

const areas = { orders: "Мои заказы", selections: "Подборки", finance: "Документы и финансы", team: "Сотрудники" } as const;
export const dynamic = "force-dynamic";

export default async function AgencyArea({params,searchParams}: {params:Promise<{area:string}>;searchParams:Promise<{from?:string;to?:string;reference?:string;document?:string;request?:string;payment?:string; service?:string; status?:string; agency?:string}>}) {
  const { area } = await params;
  if (!Object.hasOwn(areas, area)) notFound();
  const query = await searchParams;
  const selected = typeof query.agency === "string" ? query.agency : undefined;
  const user = await requireRole("agent", `/agents/${area}${selected ? `?agency=${encodeURIComponent(selected)}` : ""}`);
  const agency = await activeAgency(user.userId, selected);
  if (!agency) return <div className="container inner-page"><h1>Доступ к агентству закрыт</h1><a href="/agents/cabinet" className="back-link">Вернуться в кабинет</a></div>;
  const db = getDb();
  const title = areas[area as keyof typeof areas];
  let content;
  if (area === "selections") {
    const records = await db.query.selections.findMany({ where: eq(selections.agencyId, agency.id), orderBy: desc(selections.createdAt) });
    const catalog=await readCatalog();
    const offers = [
      ...(catalog.packages ?? tours).map((tour) => ({ id: `tour:${tour.slug}`, name: tour.name })), ...(catalog.busTrips ?? busTours).map((tour) => ({ id: `bus:${tour.slug}`, name: tour.name })),
      ...catalogExcursions(catalog).map((item) => ({ id: `excursion:${item.slug}`, name: item.name })), ...flights.map((item) => ({ id: `flight:${item.slug}`, name: `${item.route} · ${item.number}` })),
      ...(catalog.properties ?? hotels).map((hotel) => ({ id: `hotel:${hotel.slug}`, name: hotel.name })),
    ];
    content = <div className="service-layout"><section className="panel service-copy"><h2>Сохранённые подборки</h2>
      {records.length ? <ul className="quote-lines">{records.map((item) => <li key={item.id}><a className="text-link" href={`/selections/${item.id}`}>{item.title}</a></li>)}</ul> : <p>Здесь появятся созданные подборки.</p>}
    </section>{await activeAgency(user.userId, agency.id, true) && <SelectionForm agencyId={agency.id} offers={offers} />}</div>;
  } else if (area === "team") {
    const members = await db.query.agencyMembers.findMany({ where:eq(agencyMembers.agencyId, agency.id) });
    const owner = agency.owner === user.userId;
    content = <div className="service-layout"><section className="panel service-copy"><h2>Права сотрудников</h2>{members.length ? <ul className="team-list">{members.map((member) => <li key={member.id}><strong>{member.email}</strong><p>{member.role === "agent" ? "Агент" : "Наблюдатель"} · {member.active ? member.accountId ? "доступ открыт" : "ожидает принятия приглашения" : "заблокирован"}</p>
      {owner && <div className="order-actions">
        <StageAction path="/api/agency" data={{ action:"member", id:agency.id, email:member.email, role:member.role, active:!member.active }} label={member.active ? "Заблокировать" : "Восстановить"} soft />
        {member.active && member.accountId && <StageAction path="/api/agency" data={{ action:"member", id:agency.id, email:member.email, role:member.role === "agent" ? "viewer" : "agent", active:true }} label={member.role === "agent" ? "Оставить только просмотр" : "Разрешить оформление"} soft />}
      </div>}
    </li>)}</ul> : <p>Дополнительных сотрудников ещё нет.</p>}</section>{owner && <MemberForm agencyId={agency.id} />}</div>;
  } else {
    const filter = query.status;
    const status = filter && Object.hasOwn(bookingLabels, filter) ? filter as keyof typeof bookingLabels : undefined;
    const payment = area === "orders" && typeof query.payment === "string" && Object.hasOwn(paymentLabels,query.payment) ? query.payment as keyof typeof paymentLabels : undefined;
    const service = area === "orders" && typeof query.service === "string" && Object.hasOwn(serviceLabels,query.service) ? query.service : undefined;
    const choose=<T extends object,>(labels:T,v?:string)=>area==="orders"&&typeof v==="string"&&Object.hasOwn(labels,v)?v as keyof T:undefined;
    const document=choose(documentLabels,query.document);
    const request=choose(requestStatusLabels,query.request);
    const reference=area==="orders"&&typeof query.reference==="string"?query.reference.trim().toUpperCase().slice(0,40):"";
    const day=(s?:string)=>area==="orders"&&typeof s==="string"&&isDate(s)?s:"";
    const from=day(query.from),to=day(query.to);
    const start=from?new Date(from+"T00:00:00+03:00").toISOString():"";
    const end=to?new Date(Date.parse(to+"T00:00:00+03:00")+86400000).toISOString():"";
    const orders = request?[]:await db.query.reservations.findMany({ where: and(eq(reservations.agencyId, agency.id),
      document?eq(reservations.documentState,document):undefined,reference?eq(reservations.reference,reference):undefined,
      start?gte(reservations.createdAt,start):undefined,end?lt(reservations.createdAt,end):undefined, payment ? eq(reservations.payment,payment) : undefined, service ? eq(reservations.kind,service as typeof reservations.$inferSelect.kind) : undefined, status && area === "orders" ? eq(reservations.status, status) : undefined), orderBy: desc(reservations.createdAt) });
    const requests = area === "orders" && !payment && !status && !document ? await db.query.tourRequests.findMany({ where:and(eq(tourRequests.agencyId, agency.id),
      request?eq(tourRequests.status,request):undefined,reference?eq(tourRequests.reference,reference):undefined,
      start?gte(tourRequests.createdAt,start):undefined,end?lt(tourRequests.createdAt,end):undefined, service ? eq(tourRequests.service, service) : undefined), orderBy:desc(tourRequests.createdAt) }) : [];
    const payable = orders.filter((item) => item.status === "confirmed" && (item.payment === "unpaid" || item.payment === "declined" || item.payment === "none"));
    const paid = orders.filter((item) => item.payment === "paid" || item.payment === "refund_requested");
    content = <section className="panel service-copy">
      {area === "orders" ? <form method="get" className="order-actions"><input type="hidden" name="agency" value={agency.id} /><label>Статус брони<select name="status" defaultValue={status ?? ""}><option value="">Все</option>{Object.entries(bookingLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
        <label>Статус заявки<select name="request" defaultValue={request??""}><option value="">Все</option>{Object.entries(requestStatusLabels).map(([v,label])=><option key={v} value={v}>{label}</option>)}</select></label>
        <label>Документы<select name="document" defaultValue={document??""}><option value="">Все</option>{Object.entries(documentLabels).map(([v,label])=><option key={v} value={v}>{label}</option>)}</select></label>
        <label>Номер заказа<input name="reference" defaultValue={reference} maxLength={40}/></label>
        <label>Создан с<input name="from" type="date" defaultValue={from}/></label>
        <label>Создан по<input name="to" type="date" defaultValue={to}/></label>
        <label>Оплата<select name="payment" defaultValue={payment ?? ""}><option value="">Любая</option>{Object.entries(paymentLabels).map(([id,label]) => <option value={id} key={id}>{label}</option>)}</select></label>
        <label>Услуга<select name="service" defaultValue={service ?? ""}><option value="">Все услуги</option>{Object.entries(serviceLabels).map(([id,label]) => <option value={id} key={id}>{label}</option>)}</select></label>
        <button className="button button-outline" type="submit">Показать</button>
        <a className="text-link" href={"/agents/orders?agency="+agency.id}>Сбросить</a>
        {from&&to&&to<from&&<p role="alert">Конец периода раньше начала.</p>}
        {request&&(document||payment||status)&&<p role="alert">Выберите отдельно статус заявки или параметры брони.</p>}</form>
        : <div className="status-grid"><div><small>К оплате</small><strong>{money(payable.reduce((total, item) => total + item.price, 0))}</strong></div><div><small>Оплачено</small><strong>{money(paid.reduce((total, item) => total + item.price, 0))}</strong></div><div><small>Комиссия по оплатам</small><strong>{money(paid.filter(item => item.payment === "paid").reduce((total, item) => total + Math.round(item.price * item.commission) / 100, 0))}</strong></div></div>}
      {area === "finance" && <p>Комиссия для новых бронирований — {agency.commission}%.</p>}
      {!request&&<><h2>Бронирования</h2>
      {orders.length ? <ul className="record-list">{orders.map((order) => <li key={order.reference}><div><a className="text-link" href={`/orders/${order.token}`}>{order.name}</a><p>{order.reference} · {serviceLabels[order.kind]}</p><small>Документы · {documentLabels[order.documentState]}</small>
        {area === "finance" && order.status === "confirmed" && <div className="order-actions">
          <a className="text-link" href={`/orders/${order.token}/document?kind=invoice`}>Счёт</a>
          {(order.documentState === "issued") && <a className="text-link" href={`/orders/${order.token}/document`}>{order.kind === "flight" ? "Маршрут-квитанция" : "Ваучер"}</a>}
        </div>}
      </div><div><strong>{bookingLabels[order.status]}</strong><p>{paymentLabels[order.payment]}{order.status === "confirmed" && order.dueAt && ["none","declined","unpaid"].includes(order.payment) && ` · до ${shortDate(order.dueAt)}`}</p></div><strong>{money(order.price)}</strong></li>)}</ul> : <p>Подходящих бронирований пока нет.</p>}</>}
      {area === "finance" && agency.owner === user.userId && agency.document && <><h2>Договор и документы агентства</h2>
        <div className="order-actions">{agencyDocumentKeys(agency.document).map((key, index) => <a className="text-link" key={key} href={`/api/agency/document/${agency.id}?file=${index}`}>{index ? `Документ ${index}` : "Скачать договор"}</a>)}</div></>}
      {area === "orders" && !payment && !status && !document && <><h2>Заявки для клиентов</h2>{requests.length ? <ul className="record-list">{requests.map((request) => <li key={request.reference}><div><a className="text-link" href={`/request-status/${request.statusToken}`}>{request.tourName}</a><p>{request.reference} · {serviceLabels[request.service]}</p></div><strong>{requestStatusLabels[request.status]}</strong><strong>{request.totalByn || request.discount ? money(request.totalByn) : "По запросу"}</strong></li>)}</ul> : <p>Заявок пока нет.</p>}</>}
    </section>;
  }
  return <div className="container inner-page"><a className="back-link" href={`/agents/cabinet?agency=${agency.id}`}>Кабинет агентства</a><h1>{title}</h1><p className="page-intro">{agency.name}</p>{content}</div>;
}
