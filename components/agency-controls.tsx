"use client";

import { type FormEvent, useState } from "react";
import { postStage, useStageSubmission } from "./checkout-tools";

export function StageAction({ path, data, label, soft = false }: { path: string; data: object; label: string; soft?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run() {
    setBusy(true); setError("");
    try {
      const result = await postStage(path, data);
      if (result.path && /^\/agents\?agency=[a-f0-9-]{36}$/.test(result.path)) window.location.assign(result.path);
      else window.location.reload();
    }
    catch (err) { setError(err instanceof Error ? err.message : "Стенд не сохранил данные."); setBusy(false); }
  }
  return <div><button className={`button ${soft ? "button-outline" : "button-primary"}`} type="button" disabled={busy} onClick={run}>{label}</button>
    {error && <p className="form-error" role="alert">{error}</p>}</div>;
}

export function AgencyRegistration() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/agency/register", { method: "POST", body: form });
      const body = await response.json() as { error?: string };
      if (!response.ok) throw new Error(body.error ?? "Не удалось сохранить заявку.");
      window.location.assign("/agents");
    } catch (problem) { setError(problem instanceof Error ? problem.message : "Не удалось сохранить заявку."); setBusy(false); }
  }
  return <form className="panel stage-form" onSubmit={send}>
    <h2>Запросить подключение</h2><p className="muted">Укажите вымышленные реквизиты. Пример УНП — 123456789.</p>
    <label>Название агентства<input name="name" maxLength={85} required placeholder="Демо Тревел" /></label>
    <div className="two-fields"><label>УНП<input name="unp" pattern="[0-9]{9}" inputMode="numeric" maxLength={9} required /></label><label>Контактное лицо<input name="contactName" minLength={2} maxLength={70} required /></label></div>
    <div className="two-fields"><label>Рабочий email<input name="email" type="email" required placeholder="agency@example.com" /></label><label>Телефон<input name="phone" type="tel" required placeholder="+375 29 000 00 00" /></label></div>
    <label>Договор для проверки<input name="document" type="file" accept=".pdf,.txt,application/pdf,text/plain" required /></label>
    <a className="text-link" href="/samples/agency-agreement.txt" download>Скачать образец для теста</a>
    {error && <p className="form-error" role="alert">{error}</p>}<button className="button button-primary" disabled={busy} type="submit">Отправить на проверку</button>
  </form>;
}

export function SelectionForm({ agencyId, offers }: { agencyId: string; offers: { id: string; name: string }[] }) {
  const { busy, error, submit } = useStageSubmission("/api/agency");
  return <form className="panel stage-form" onSubmit={(event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    void submit({ action: "selection", id: agencyId, title: data.get("title"), offers: data.getAll("offers") });
  }}>
    <h2>Новая подборка</h2>
    <label>Название<input name="title" required minLength={2} maxLength={90} placeholder="Семейный отдых" /></label>
    <fieldset className="file-list"><legend>Предложения</legend>{offers.map((offer) => <label key={offer.id} className="checkbox-row"><input name="offers" value={offer.id} type="checkbox" /><span>{offer.name}</span></label>)}</fieldset>
    {error && <p role="alert" className="form-error">{error}</p>}
    <button className="button button-primary" disabled={busy} type="submit">Создать ссылку для клиента</button>
  </form>;
}

export function MemberForm({ agencyId }: { agencyId: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true); setError("");
    try { await postStage("/api/agency", { action:"member", id:agencyId, email:data.get("email"), role:data.get("role"), active:true }); window.location.reload(); }
    catch (problem) { setError(problem instanceof Error ? problem.message : "Не удалось добавить сотрудника."); setBusy(false); }
  }
  return <form className="panel stage-form" onSubmit={send}>
    <h2>Добавить сотрудника</h2><p className="muted">Права начнут действовать при входе сотрудника в закрытый стенд с указанным email.</p>
    <label>Email сотрудника<input name="email" type="email" required /></label>
    <label>Права<select name="role"><option value="agent">Агент · оформлять заказы</option><option value="viewer">Наблюдатель · просмотр</option></select></label>
    {error && <p role="alert" className="form-error">{error}</p>}<button className="button button-primary" disabled={busy} type="submit">Сохранить доступ</button>
  </form>;
}

export function CopySelectionLink() {
  const [notice, setNotice] = useState("");
  return <div className="order-actions"><button className="button button-outline" type="button" onClick={async () => {
    try { await navigator.clipboard.writeText(location.href); setNotice("Ссылка скопирована."); }
    catch { setNotice("Скопируйте адрес из строки браузера."); }
  }}>Скопировать ссылку</button><span role="status">{notice}</span></div>;
}
