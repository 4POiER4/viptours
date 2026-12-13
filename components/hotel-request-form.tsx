"use client";

import { useState } from "react";
import type { HotelSearch } from "@/lib/hotels";
import { ContactFields, PromoField, useStageSubmission } from "./checkout-tools";

export function HotelRequestForm({ search, offer, expectedTotal, agencyId }: {
  search: HotelSearch; offer: string; expectedTotal: number; agencyId?: string;
}) {
  const [promo, setPromo] = useState("");
  const { busy, error, submit } = useStageSubmission("/api/requests");
  const selection = { ...search, service: "hotel", offer, expectedTotal, agencyId };

  return <form className="panel stage-form" onSubmit={(event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void submit({ ...selection, promo, name: String(form.get("name")), contact: String(form.get("contact")), acceptedTotal: form.has("acceptedTotal") ? Number(form.get("acceptedTotal")) : expectedTotal, consent: form.has("consent") });
  }}>
    <h2>Оставить заявку на отель</h2>
    <p>Менеджер проверит наличие номеров и согласует стоимость проживания.</p>
    <ContactFields />
    {expectedTotal > 0 && <PromoField path="/api/requests/quote" data={selection} update={setPromo} />}
    {error && <p className="form-error" role="alert">{error}</p>}
    <button className="button button-primary" type="submit" disabled={busy}>{busy ? "Отправляем…" : "Отправить заявку"}</button>
  </form>;
}
