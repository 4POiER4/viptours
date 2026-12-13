import { notFound } from "next/navigation";
import { visibleBooking } from "@/lib/reservations";
import { money, shortDate } from "@/lib/tours";

export const dynamic = "force-dynamic";

export default async function Document({params,searchParams}: {params:Promise<{token:string}>;searchParams:Promise<{kind?:string}>}) {
  const { token } = await params;
  const order = await visibleBooking(token);
  const invoice = (await searchParams).kind === "invoice";
  if (!order || (!invoice && order.documentState !== "issued") || order.status !== "confirmed" || (invoice && !order.agencyId) ||
    (!invoice && order.kind === "flight" && !["paid", "refund_requested"].includes(order.payment))) notFound();
  const title = invoice ? "Счёт на оплату" : order.kind === "flight" ? "Маршрут-квитанция" : "Ваучер";
  return <div className="container inner-page print-area"><a className="back-link print-hide" href={`/orders/${token}`}>К заказу</a><h1>{title}</h1>
    <p className="page-intro">VIP TOURS Travel · демонстрационный документ · {order.reference}</p>
    <dl className="panel print-document"><div><dt>Поездка</dt><dd>{order.name} · {order.route}</dd></div><div><dt>Дата</dt><dd>{shortDate(order.departure)}{order.returnDate ? ` · обратно ${shortDate(order.returnDate)}` : ""}</dd></div>
      <div><dt>Тариф или место встречи</dt><dd>{order.fare}</dd></div><div><dt>Участники</dt><dd>{(JSON.parse(order.travelers) as string[]).join(", ")}</dd></div><div><dt>Сумма</dt><dd>{money(order.price)}</dd></div>
      {invoice && order.dueAt && <div><dt>Оплатить до</dt><dd>{shortDate(order.dueAt)}</dd></div>}</dl>
  </div>;
}
