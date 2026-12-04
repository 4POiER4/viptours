import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { CircleCheck } from "lucide-react";
import { getDb } from "@/db";
import { tourRequests } from "@/db/schema";
import { duration, groupSize, money, shortDate } from "@/lib/tours";

export const metadata: Metadata = { title: "Статус заявки" };
export const dynamic = "force-dynamic";

export default async function RequestStatus({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[a-f0-9]{64}$/.test(token)) notFound();

  const request = await getDb().query.tourRequests.findFirst({
    where: eq(tourRequests.statusToken, token),
    columns: { reference: true, tourName: true, destination: true, departure: true, nights: true, adults: true, children: true, totalByn: true },
  });
  if (!request) notFound();

  return (
    <div className="container inner-page status-page">
      <section className="panel status-panel">
        <span className="success-icon"><CircleCheck size={30} /></span>
        <p className="status-label">Заявка {request.reference}</p>
        <h1>Тестовая заявка принята</h1>
        <p>Заявка сохранена на стенде. Сохраните ссылку, чтобы снова открыть её статус.</p>
        <dl>
          <div><dt>Тур</dt><dd>{request.tourName} · {request.destination}</dd></div>
          <div><dt>Дата выезда</dt><dd>{shortDate(request.departure)} · {duration(request.nights)}</dd></div>
          <div><dt>Туристы</dt><dd>{groupSize(request.adults, request.children)}</dd></div>
          <div><dt>Предварительная стоимость</dt><dd>{money(request.totalByn)}</dd></div>
        </dl>
        <a className="button button-primary" href="/">Вернуться к подбору</a>
      </section>
    </div>
  );
}
