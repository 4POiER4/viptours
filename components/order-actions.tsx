"use client";

import { useState } from "react";
import { postStage } from "./checkout-tools";

export function OrderActions({ token, actions }: { token: string; actions: { key: string; label: string; primary?: boolean }[] }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note,setNote] = useState("");
  async function change(action: string) {
    setBusy(true);
    setError("");
    try { await postStage(`/api/bookings/${token}`, { action,note:action==="request_change" ? note : undefined }); window.location.reload(); }
    catch (err) { setError(err instanceof Error ? err.message : "Стенд не сохранил статус."); setBusy(false); }
  }
  return <>{actions.length > 0 && <div className="order-actions">
    {actions.some(item=>item.key==="request_change") && <label className="full-width">Что изменить в заказе<textarea maxLength={500} rows={2} placeholder="Опишите пожелания без паспортных данных" value={note} onChange={event=>setNote(event.target.value)} /></label>}
    {actions.map(({ key, label, primary }) => <button key={key} className={`button ${primary ? "button-primary" : "button-outline"}`} disabled={busy} onClick={() => change(key)}>{label}</button>)}
  </div>}{error && <p className="form-error" role="alert">{error}</p>}</>;
}

export function OrderPaymentDate({ token, dueAt }: { token: string; dueAt: string | null }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return <form className="order-actions" onSubmit={async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true); setError("");
    try { await postStage(`/api/bookings/${token}`, { action: "payment_due", dueAt: form.get("dueAt") }); window.location.reload(); }
    catch (problem) { setError(problem instanceof Error ? problem.message : "Не удалось сохранить срок оплаты."); setBusy(false); }
  }}>
    <label>Срок оплаты<input type="date" name="dueAt" defaultValue={dueAt ?? ""} /></label>
    <button className="button button-outline" disabled={busy} type="submit">Сохранить срок</button>
    {error && <p className="form-error" role="alert">{error}</p>}
  </form>;
}

export function SupplierPrice({token}: {token:string}) {
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);
  return <form className="order-actions" onSubmit={async (event) => {
    event.preventDefault();
    const newPrice = Number(new FormData(event.currentTarget).get("price"));
    setBusy(true);
    try { await postStage(`/api/bookings/${token}`, { action:"supplier_price", newPrice }); window.location.reload(); }
    catch (problem) { setError(problem instanceof Error ? problem.message : "Не удалось изменить цену."); setBusy(false); }
  }}>
    <label>Новый итог со скидкой, BYN<input type="number" name="price" required min={1} max={10000000} /></label>
    <button className="button button-outline" disabled={busy}>Согласовать с агентом</button>
    {error && <p className="form-error" role="alert">{error}</p>}
  </form>;
}
