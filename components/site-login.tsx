"use client";

import { useState, type FormEvent } from "react";
import { postStage } from "./checkout-tools";

export function SiteLogin({ role, next, secondFactor = false }: { role: "admin" | "agent"; next: string; secondFactor?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      const { path } = await postStage("/api/auth/login", { role, next, email: data.get("email"), password: data.get("password"), code: data.get("code") ?? "" });
      if (!path) throw new Error("Сайт не вернул адрес кабинета.");
      window.location.assign(path);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Не удалось войти.");
      setBusy(false);
    }
  }

  return <form className="panel stage-form" onSubmit={submit}>
    <label>{role === "admin" ? "Рабочая почта сотрудника" : "Рабочий email"}<input name="email" type="email" autoComplete="username" required maxLength={120} /></label>
    <label>Пароль<input name="password" type="password" autoComplete="current-password" required maxLength={200} /></label>
    {role==="admin" && <label>Код из приложения-аутентификатора{!secondFactor && " (если подключён)"}<input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required={secondFactor} /></label>}
    {error && <p className="form-error" role="alert">{error}</p>}
    <button className="button button-primary" disabled={busy} type="submit">{busy ? "Входим…" : "Войти"}</button>
  </form>;
}
