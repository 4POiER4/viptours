"use client";

import { type FormEvent, useRef, useState } from "react";

export function RequestForm({ tourSlug, adults, children }: { tourSlug: string; adults: number; children: number }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef(false);
  const attempt = useRef<{ payload: string; id: string } | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    const form = new FormData(event.currentTarget);
    const details = {
      tourSlug, adults, children,
      name: String(form.get("name") ?? "").trim(), contact: String(form.get("contact") ?? "").trim(),
      consent: form.get("consent") === "on",
    };
    const payload = JSON.stringify(details);
    if (attempt.current?.payload !== payload) attempt.current = { payload, id: crypto.randomUUID() };
    pending.current = true;
    setBusy(true);
    setError("");

    try {
      const response = await fetch("/api/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...details, idempotencyKey: attempt.current.id }),
      });
      const result = await response.json();
      if (!result || typeof result !== "object") throw new Error("Invalid request response");
      const path = "statusPath" in result ? result.statusPath : null;
      if (!response.ok || typeof path !== "string" || !/^\/request-status\/[a-f0-9]{64}$/.test(path)) {
        const message = "error" in result && typeof result.error === "string" ? result.error : "Не удалось сохранить заявку. Попробуйте ещё раз.";
        setError(message);
        return;
      }
      window.location.assign(path);
    } catch {
      setError("Стенд не ответил. Нажмите «Отправить заявку» ещё раз, чтобы завершить отправку.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return (
    <form className="request-form" onSubmit={submit}>
      <h2>Оставить заявку</h2>
      <p>Для проверки укажите тестовые контакты. Например, <span className="inline-nowrap">demo@example.com</span>.</p>
      <label>Имя<input name="name" placeholder="Тестовый турист" minLength={2} maxLength={70} required /></label>
      <label>Телефон или email<input name="contact" placeholder="demo@example.com" maxLength={120} required /></label>
      <label className="checkbox-row"><input name="consent" type="checkbox" required /><span>Понимаю, что заявка тестовая.</span></label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="button button-primary" type="submit" disabled={busy}>{busy ? "Отправляем…" : "Отправить заявку"}</button>
    </form>
  );
}
