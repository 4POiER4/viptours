"use client";

import { useState } from "react";
import { postStage } from "./checkout-tools";

export function OrderActions({ token, actions }: { token: string; actions: { key: string; label: string; primary?: boolean }[] }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function change(action: string) {
    setBusy(true);
    setError("");
    try { await postStage(`/api/bookings/${token}`, { action }); window.location.reload(); }
    catch (err) { setError(err instanceof Error ? err.message : "Стенд не сохранил статус."); setBusy(false); }
  }
  return <>{actions.length > 0 && <div className="order-actions">
    {actions.map(({ key, label, primary }) => <button key={key} className={`button ${primary ? "button-primary" : "button-outline"}`} disabled={busy} onClick={() => change(key)}>{label}</button>)}
  </div>}{error && <p className="form-error" role="alert">{error}</p>}</>;
}
