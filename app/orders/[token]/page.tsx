import { notFound } from "next/navigation";
import { bookingLabels, paymentLabels, visibleBooking } from "@/lib/reservations";
import { OrderActions } from "@/components/order-actions";
import { money, shortDate } from "@/lib/tours";

export const metadata = { title: "Статус заказа" };
export const dynamic = "force-dynamic";

export default async function OrderStatus({params}: {params:Promise<{token:string}>}) {
  const { token } = await params;
  const order = await visibleBooking(token);
  if (!order) notFound();
  const flight = order.kind === "flight";
  const confirmed = order.status === "confirmed";
  const issued = confirmed && (!flight || ["paid", "refund_requested"].includes(order.payment));
  const canPay = flight && confirmed && ["unpaid", "declined", "processing"].includes(order.payment);
  const actions: { key: string; label: string; primary?: boolean }[] = [];
  if (order.status === "pending") actions.push({ key: "supplier_confirm", label: "Подтвердить бронь поставщиком", primary: true }, { key: "supplier_price", label: "Смоделировать новую цену" }, { key: "supplier_reject", label: "Смоделировать отказ" });
  if (order.status === "price_changed") actions.push({ key: "confirm_price", label: "Согласиться с новой ценой", primary: true });
  if (canPay) {
    actions.push({ key: "pay", label: order.payment === "processing" ? "Подтвердить тестовый платёж" : "Оплатить тестово", primary: true }, { key: "decline", label: "Смоделировать отказ оплаты" });
    if (order.payment !== "processing") actions.push({ key: "delay", label: "Смоделировать задержку оплаты" });
  }
  if (order.payment === "paid") actions.push({ key: "refund", label: "Запросить возврат" });
  if (order.payment === "refund_requested") actions.push({ key: "refund_confirm", label: "Подтвердить тестовый возврат", primary: true });
  if (order.agencyId && confirmed && !flight && order.kind !== "excursion") actions.push({ key: "request_change", label: "Запросить изменение" });
  if (["pending", "confirmed", "price_changed"].includes(order.status) && ["none", "unpaid", "declined"].includes(order.payment)) actions.push({ key: "cancel", label: "Отменить бронь" });
  return <div className="container inner-page status-page"><section className="panel status-panel">
    <p className="status-label">Заказ {order.reference} · тестовый</p><h1>{order.name}</h1><p>{order.route}</p>
    <div className="status-grid"><div><small>Бронь</small><strong>{bookingLabels[order.status]}</strong></div><div><small>Оплата</small><strong>{paymentLabels[order.payment]}</strong></div><div><small>Документы</small><strong>{issued ? "Готовы" : "Ожидают выдачи"}</strong></div></div>
    <dl><div><dt>Выезд</dt><dd>{shortDate(order.departure)}{order.returnDate ? ` · обратно ${shortDate(order.returnDate)}` : ""}</dd></div>
      <div><dt>{flight ? "Тариф" : "Условия"}</dt><dd>{order.fare}</dd></div><div><dt>Участники</dt><dd>{order.participants}</dd></div>
      {order.discount > 0 && <div><dt>Скидка {order.promo}</dt><dd>{money(order.discount)}</dd></div>}
      <div><dt>Итого</dt><dd>{money(order.price)}</dd></div>{order.pendingPrice !== null && <div><dt>Новая цена поставщика</dt><dd>{money(order.pendingPrice)}</dd></div>}
    </dl>
    {issued && <div className="order-actions"><a className="button button-soft" href={`/orders/${token}/document`}>{flight ? "Открыть маршрут-квитанцию" : "Открыть ваучер"}</a>
      {order.agencyId && <a className="button button-soft" href={`/orders/${token}/document?kind=invoice`}>Открыть счёт</a>}</div>}
    <OrderActions token={token} actions={actions} />
    <a className="text-link" href={order.agencyId ? `/agents/orders?agency=${order.agencyId}` : "/"}>{order.agencyId ? "К заказам агентства" : "На главную"}</a>
  </section></div>;
}
