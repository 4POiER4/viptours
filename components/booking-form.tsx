"use client";

import { type FormEvent, useState } from "react";
import { PromoField, useStageSubmission } from "./checkout-tools";
import { money, shortDate } from "@/lib/tours";

type Fare = { id: string; label: string; price: number; childPrice?: number };

export function BookingForm({ kind, offer, dates, fares, returnDate, agencyId, initialParticipants = 2, initialChildren = 0 }: {
  kind: "tour" | "bus" | "flight" | "excursion"; offer: string; dates: { date: string; seats?: number }[];
  fares: Fare[]; returnDate?: string; agencyId?: string; initialParticipants?: number; initialChildren?: number;
}) {
  const [selectedDate, setDate] = useState(dates.find((item) => item.seats !== 0)?.date ?? "");
  const [fare, setFare] = useState(fares[0]);
  const [participants, setParticipants] = useState(initialParticipants);
  const [childrenCount, setChildren] = useState(initialChildren);
  const children = Math.min(childrenCount, participants - 1);
  const price = fare.price * (participants - children) + (fare.childPrice ?? fare.price) * children;
  const [applied, setApplied] = useState<{ code: string; selection: string }>();
  const { busy, error, submit } = useStageSubmission("/api/bookings");
  const selection = { kind, offer, date: selectedDate, fare: fare.id, returnDate, agencyId, participants, children };
  const quoteKey = JSON.stringify(selection);
  const seats = dates.find(({ date }) => date === selectedDate)?.seats;

  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void submit({ ...selection, acceptedPrice: price, promo: applied?.selection === quoteKey ? applied.code : "", travelers: form.getAll("traveler"), contact: String(form.get("contact")), acceptedTotal: form.has("acceptedTotal") ? Number(form.get("acceptedTotal")) : price, consent: form.has("consent") });
  }

  return <form className="panel stage-form" onSubmit={send}>
    <h2>{kind === "flight" ? "Данные пассажиров" : "Забронировать поездку"}</h2>
    {!selectedDate && <p role="status">Свободных дат пока нет.</p>}
    <label>Дата выезда<select value={selectedDate} onChange={(e) => setDate(e.target.value)} required>
      {dates.map(({ date, seats }) => <option key={date} value={date} disabled={seats === 0}>{shortDate(date)}{seats !== undefined ? ` · мест: ${seats}` : ""}</option>)}
    </select></label>
    {fares.length > 1 && <label>Тариф<select value={fare.id} onChange={(e) => setFare(fares.find((item) => item.id === e.target.value) ?? fares[0])}>
      {fares.map((item) => <option key={item.id} value={item.id}>{item.label} · {money(item.price)} за пассажира</option>)}
    </select></label>}
    {returnDate && <p className="muted">Обратный рейс {shortDate(returnDate)} учтён в стоимости.</p>}
    <label>{kind === "flight" ? "Пассажиры" : "Участники"}<select value={participants} onChange={(e) => { setParticipants(Number(e.target.value)); setChildren(Math.min(children, Number(e.target.value) - 1)); }}>
      {Array.from({ length: kind === "tour" ? 10 : 9 }, (_, i) => <option key={i + 1}>{i + 1}</option>)}
    </select></label>
    {kind === "tour" && <label>Из них детей<select value={children} onChange={(e) => setChildren(Number(e.target.value))}>
      {Array.from({ length: Math.min(5, participants) }, (_, i) => <option key={i}>{i}</option>)}
    </select></label>}
    {Array.from({ length: participants }, (_, i) => <label key={i}>{kind === "flight" ? "Пассажир" : "Участник"} {i + 1}<input name="traveler" required minLength={2} maxLength={80} placeholder="Имя и фамилия" /></label>)}
    <label>Контакт<input name="contact" placeholder="demo@example.com" required maxLength={120} /></label>
    <p className="price-line"><span>Стоимость до скидки</span><strong>{money(price)}</strong></p>
    <PromoField path="/api/bookings/quote" data={selection} update={(code) => setApplied({ code, selection: quoteKey })} />
    <label className="checkbox-row"><input name="consent" type="checkbox" required /><span>Использую вымышленные данные для тестовой брони.</span></label>
    {seats !== undefined && seats < participants && <p className="form-error">На эту дату доступно меньше мест. Измените дату или количество участников.</p>}
    {error && <p className="form-error" role="alert">{error}</p>}
    <button className="button button-primary" type="submit" disabled={busy || !selectedDate || (seats !== undefined && seats < participants)}>{busy ? "Бронируем…" : "Забронировать"}</button>
  </form>;
}
