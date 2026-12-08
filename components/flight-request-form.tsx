"use client";

import type { FlightSearch } from "@/lib/flight-quotes";
import { ContactFields, useStageSubmission } from "./checkout-tools";

export function FlightRequestForm({ search, offer, expectedTotal, agencyId }: {
  search: FlightSearch; offer?: string; expectedTotal?: number; agencyId?: string;
}) {
  const { busy, error, submit } = useStageSubmission("/api/requests");
  return <form className="panel stage-form" onSubmit={(event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void submit({ ...search, service: "flight", offer, expectedTotal, agencyId, name: String(form.get("name")), contact: String(form.get("contact")), consent: form.has("consent") });
  }}>
    <h2>Оставить заявку</h2>
    <p>Укажите телефон для звонка менеджера. Для теста подойдёт +375 29 000 00 00.</p>
    <ContactFields kind="phone" />
    {error && <p className="form-error" role="alert">{error}</p>}
    <button className="button button-primary" type="submit" disabled={busy}>{busy ? "Отправляем…" : "Отправить заявку"}</button>
  </form>;
}
