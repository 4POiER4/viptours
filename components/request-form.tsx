"use client";

import { type FormEvent, useState } from "react";
import { ContactFields, PromoField, useStageSubmission } from "./checkout-tools";

export function RequestForm({ expectedDate, expectedTotal, tourSlug, adults, childCount: children, service = "tour", agencyId }: {
  expectedDate:string;expectedTotal:number;tourSlug: string; adults: number; childCount: number; service?: "tour" | "bus"; agencyId?: string;
}) {
  const { busy, error, submit } = useStageSubmission("/api/requests");
  const [promo, setPromo] = useState("");
  const selection = { expectedDate, expectedTotal, service, offer: tourSlug, adults, children, agencyId };

  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void submit({ ...selection, promo, name: String(form.get("name")), contact: String(form.get("contact")), acceptedTotal: form.has("acceptedTotal") ? Number(form.get("acceptedTotal")) : undefined, consent: form.has("consent") });
  }

  return (
    <form className="request-form" onSubmit={send}>
      <h2>Оставить заявку</h2>
      <p>Укажите тестовые контакты, например <span className="inline-nowrap">demo@example.com</span>.</p>
      <ContactFields />
      <PromoField path="/api/requests/quote" data={selection} update={setPromo} />
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="button button-primary" type="submit" disabled={busy}>{busy ? "Отправляем…" : "Отправить заявку"}</button>
    </form>
  );
}
