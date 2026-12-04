"use client";

import { useRef, useState } from "react";
import { money } from "@/lib/tours";

export async function postStage(path: string, input: object) {
  const response = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) });
  const result = await response.json() as { error?: string; statusPath?: string; path?: string; total?: number; price?: number; discount?: number };
  if (!response.ok) throw new Error(result.error ?? "Стенд не сохранил данные. Попробуйте ещё раз.");
  return result;
}

export function useStageSubmission(endpoint: string) {
  const attempt = useRef<{ key: string; fingerprint: string } | null>(null);
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(data: object) {
    if (pending.current) return;
    const value = JSON.stringify(data);
    if (attempt.current?.fingerprint !== value) attempt.current = { key: crypto.randomUUID(), fingerprint: value };
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      const { statusPath, path } = await postStage(endpoint, { ...data, idempotencyKey: attempt.current.key });
      const next = statusPath ?? path;
      if (!next || !/^\/(request-status|orders|agents|selections)(\/[-a-zA-Z0-9]+)?$/.test(next)) throw new Error("Стенд вернул неверную ссылку.");
      window.location.assign(next);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Стенд не сохранил данные.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return { busy, error, submit };
}

export function ContactFields({ kind = "any" }: { kind?: "phone" | "any" }) {
  return <>
    <label>Имя<input name="name" placeholder="Тестовый турист" minLength={2} maxLength={70} required /></label>
    <label>{kind === "phone" ? "Телефон" : "Телефон или email"}<input name="contact" type={kind === "phone" ? "tel" : "text"} placeholder={kind === "phone" ? "+375 29 000 00 00" : "demo@example.com"} maxLength={120} required /></label>
    <label className="checkbox-row"><input name="consent" type="checkbox" required /><span>Понимаю, что заявка тестовая.</span></label>
  </>;
}

export function PromoField({ path, data, update }: { path: string; data: object; update: (code: string) => void }) {
  const [code, setCode] = useState("");
  const [applied, setApplied] = useState<{ fingerprint: string; price: number; total: number; discount: number } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const details = JSON.stringify(data);

  async function apply() {
    setBusy(true);
    setError("");
    try {
      const result = await postStage(path, { ...data, promo: code });
      if (typeof result.price !== "number" || typeof result.total !== "number" || typeof result.discount !== "number") throw new Error("Стоимость недоступна.");
      setApplied({ price: result.price, total: result.total, discount: result.discount, fingerprint: details });
      update(code.trim());
    } catch (err) {
      setApplied(null);
      update("");
      setError(err instanceof Error ? err.message : "Скидка недоступна.");
    } finally { setBusy(false); }
  }

  const current = applied?.fingerprint === details ? applied : null;
  return <div className="promo-field">
    <div><label>Промокод<input value={code} maxLength={30} onChange={(event) => { setCode(event.target.value); setApplied(null); setError(""); update(""); }} /></label>
    <button className="button button-outline" type="button" disabled={!code.trim() || busy} onClick={apply}>Применить</button></div>
    {error && <p className="form-error" role="alert">{error}</p>}
    {current && <p role="status">Цена {money(current.price)} · скидка {money(current.discount)} · итог <strong>{money(current.total)}</strong></p>}
    {applied && !current && <p>Параметры изменились. Примените промокод заново.</p>}
  </div>;
}
