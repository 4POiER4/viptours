import { notFound } from "next/navigation";
import { documentLabels, bookingLabels, paymentLabels, visibleBooking } from "@/lib/reservations";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { auditEvents } from "@/db/schema";
import { SupplierPrice, OrderActions, OrderPaymentDate } from "@/components/order-actions";
import { getSiteUser } from "@/lib/site-auth";
import { activeAgency } from "@/lib/stage-store";
import { money, shortDate } from "@/lib/tours";

const historyLabels: Record<string,string> = {
  document_issue:"Документ выдан", document_withdraw:"Документ отозван",
  supplier_confirm:"Бронь подтверждена", supplier_reject:"Поставщик отказал", supplier_price:"Предложена новая цена",
  confirm_price:"Агент согласовал цену", pay:"Оплата получена", decline:"Платёж отклонён", delay:"Платёж обрабатывается",
  refund:"Запрошен возврат", refund_confirm:"Возврат подтверждён", cancel:"Бронь отменена", request_change:"Запрошено изменение",
};
export const metadata = { title: "Статус заказа" };
export const dynamic = "force-dynamic";

export default async function OrderStatus({params}: {params:Promise<{token:string}>}) {
  const { token } = await params;
  const order = await visibleBooking(token);
  if (!order) notFound();
  const history = await getDb().query.auditEvents.findMany({ where:eq(auditEvents.entity,order.reference), orderBy:desc(auditEvents.createdAt) });
  const user = await getSiteUser();
  const staff = user?.role === "admin";
  const editable = staff || !order.agencyId || Boolean(user && await activeAgency(user.userId, order.agencyId, true));
  const flight = order.kind === "flight";
  const confirmed = order.status === "confirmed";
  const issued = confirmed && order.documentState === "issued";
  const canPay = flight && confirmed && ["unpaid", "declined", "processing"].includes(order.payment);
  const actions: { key: string; label: string; primary?: boolean }[] = [];
  if (staff && order.status === "pending") actions.push({ key: "supplier_confirm", label: "Подтвердить тестовую бронь", primary: true }, { key: "supplier_reject", label: "Смоделировать отказ" });
  if (!staff && editable && order.status === "price_changed") actions.push({ key: "confirm_price", label: "Согласиться с новой ценой", primary: true });
  if (staff && confirmed && (!flight || order.payment==="paid")) actions.push(issued ? {key:"document_withdraw",label:"Отозвать документ"} : {key:"document_issue",label:"Выдать документ"});
  if (staff && canPay) {
    actions.push({ key: "pay", label: "Отметить тестовую оплату", primary: true }, { key: "decline", label: "Смоделировать отказ оплаты" });
    if (order.payment !== "processing") actions.push({ key: "delay", label: "Смоделировать задержку оплаты" });
  }
  if (staff && !flight && order.agencyId && confirmed && order.payment === "none") actions.push({ key: "pay", label: "Отметить тестовую оплату" });
  if (editable && order.payment === "paid") actions.push({ key: "refund", label: "Запросить возврат" });
  if (staff && order.payment === "refund_requested") actions.push({ key: "refund_confirm", label: "Подтвердить тестовый возврат", primary: true });
  if (editable && order.agencyId && confirmed && !flight && order.payment === "none" && order.kind !== "excursion") actions.push({ key: "request_change", label: "Запросить изменение" });
  if (editable && ["pending", "confirmed", "price_changed"].includes(order.status) && ["none", "unpaid", "declined"].includes(order.payment)) actions.push({ key: "cancel", label: "Отменить бронь" });
  return <div className="container inner-page status-page"><section className="panel status-panel">
    <p className="status-label">Заказ {order.reference} · тестовый</p><h1>{order.name}</h1><p>{order.route}</p>
    <div className="status-grid"><div><small>Бронь</small><strong>{bookingLabels[order.status]}</strong></div><div><small>Оплата</small><strong>{paymentLabels[order.payment]}</strong></div><div><small>Документы</small><strong>{documentLabels[order.documentState]}</strong></div></div>
    {order.changeNote && <p className="dialog-log">Последнее пожелание · {order.changeNote}</p>}
    <dl><div><dt>Выезд</dt><dd>{shortDate(order.departure)}{order.returnDate ? ` · обратно ${shortDate(order.returnDate)}` : ""}</dd></div>
      {staff && <><div><dt>Контакт</dt><dd>{order.contact}</dd></div><div><dt>Туристы</dt><dd>{(JSON.parse(order.travelers) as string[]).join(", ")}</dd></div></>}
      <div><dt>{flight ? "Тариф" : "Условия"}</dt><dd>{order.fare}</dd></div><div><dt>Участники</dt><dd>{order.participants}</dd></div>
      {order.discount > 0 && <div><dt>Скидка {order.promo}</dt><dd>{money(order.discount)}</dd></div>}
      <div><dt>Итого</dt><dd>{money(order.price)}</dd></div>{order.pendingPrice !== null && <div><dt>Новая цена поставщика</dt><dd>{money(order.pendingPrice)}</dd></div>}
      {confirmed && order.dueAt && ["none","declined","unpaid"].includes(order.payment) && <div><dt>Оплатить до</dt><dd>{shortDate(order.dueAt)}</dd></div>}
    </dl>
    {confirmed && <div className="order-actions">{issued && <a className="button button-soft" href={`/orders/${token}/document`}>{flight ? "Открыть маршрут-квитанцию" : "Открыть ваучер"}</a>}
      {order.agencyId && <a className="button button-soft" href={`/orders/${token}/document?kind=invoice`}>Открыть счёт</a>}</div>}
    {staff && confirmed && (flight || order.agencyId) && ["none","declined","unpaid"].includes(order.payment) && <OrderPaymentDate token={token} dueAt={order.dueAt} />}
    {staff && order.status === "pending" && <SupplierPrice token={token} />}
    <OrderActions token={token} actions={actions} />
    <details className="record-history"><summary>История заказа</summary>
      <ul className="quote-lines">{[...history,{ id:"created",event:"Заказ создан",createdAt:order.createdAt }].map((item) =>
        <li key={item.id}><span>{historyLabels[item.event] ?? item.event}</span><small>{new Date(item.createdAt).toLocaleString("ru-RU", {timeZone:"Europe/Minsk"})}</small></li>)}</ul>
    </details>
    <a className="text-link" href={staff ? "/admin" : order.agencyId ? `/agents/orders?agency=${order.agencyId}` : "/"}>{staff ? "К управлению сайтом" : order.agencyId ? "К заказам агентства" : "На главную"}</a>
  </section></div>;
}
