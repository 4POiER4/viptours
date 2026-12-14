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
      if (result.path?.startsWith("/agents/") && !result.path.startsWith("//")) window.location.assign(result.path);
      else window.location.reload();
    }
    catch (err) { setError(err instanceof Error ? err.message : "Стенд не сохранил данные."); setBusy(false); }
  }
  return <div><button className={`button ${soft ? "button-outline" : "button-primary"}`} type="button" disabled={busy} onClick={run}>{label}</button>
    {error && <p className="form-error" role="alert">{error}</p>}</div>;
}

export function AgencyRegistration({ preview }: { preview: boolean }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    // Browsers include an empty file part even when no optional files were selected.
    const extra = event.currentTarget.querySelector<HTMLInputElement>('input[name="attachments"]');
    if (!extra?.files?.length) form.delete("attachments");
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/agency/register", { method: "POST", body: form });
      const body = await response.json() as { error?: string };
      if (!response.ok) throw new Error(body.error ?? "Не удалось сохранить заявку.");
      window.location.assign("/agents/login?registered=1");
    } catch (problem) { setError(problem instanceof Error ? problem.message : "Не удалось сохранить заявку."); setBusy(false); }
  }
  return <form className="panel stage-form" onSubmit={send}>
    <h2>Реквизиты агентства</h2>{preview && <p className="muted">Для теста используйте вымышленные данные. Пример УНП — 123456789.</p>}
    <label>Название агентства<input name="name" maxLength={85} required placeholder="Демо Тревел" /></label>
    <div className="two-fields"><label>УНП<input name="unp" pattern="[0-9]{9}" inputMode="numeric" maxLength={9} required /></label><label>Контактное лицо<input name="contactName" minLength={2} maxLength={70} required /></label></div>
    <div className="two-fields"><label>Рабочий email для входа<input name="email" type="email" autoComplete="username" required maxLength={120} /></label><label>Телефон<input name="phone" type="tel" required placeholder="+375 29 000 00 00" /></label></div>
    <div className="two-fields">
      <label>Пароль для входа<input name="password" type="password" autoComplete="new-password" minLength={12} maxLength={128} placeholder="От 12 символов" required /></label>
      <label>Повторите пароль<input name="confirmPassword" type="password" autoComplete="new-password" minLength={12} maxLength={128} required /></label>
    </div>
    <label>Договор для проверки<input name="document" type="file" accept={preview ? ".pdf,.txt" : ".pdf"} required /></label>
    <label>Дополнительные документы<input name="attachments" type="file" accept=".pdf" multiple /><small>До трёх файлов PDF, до 2 МБ каждый.</small></label>
    {preview && <a className="text-link" href="/samples/agency-agreement.txt" download>Скачать образец для теста</a>}
    <label className="checkbox-row"><input name="consent" type="checkbox" required /><span>Согласен на обработку данных для проверки агентства.</span></label>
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
  const [link, setLink] = useState("");
  const [copied, setCopied] = useState(false);
  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true); setError("");
    setLink(""); setCopied(false);
    try {
      const { path } = await postStage("/api/agency", { action:"invite", id:agencyId, email:data.get("email"), role:data.get("role") });
      if (!path) throw new Error("Сайт не вернул приглашение.");
      setLink(new URL(path, location.origin).href);
    } catch (problem) { setError(problem instanceof Error ? problem.message : "Не удалось создать приглашение."); }
    finally { setBusy(false); }
  }
  return <form className="panel stage-form" onSubmit={send}>
    <h2>Пригласить сотрудника</h2>
    <label>Email сотрудника<input name="email" type="email" required /></label>
    <label>Права<select name="role"><option value="agent">Агент · оформлять заказы</option><option value="viewer">Наблюдатель · просмотр</option></select></label>
    {error && <p role="alert" className="form-error">{error}</p>}<button className="button button-primary" disabled={busy} type="submit">Создать приглашение</button>
    {link && <div className="stage-fields">
      <label>Ссылка для сотрудника<input value={link} readOnly onFocus={(event) => event.currentTarget.select()} /></label>
      <p className="muted">Передайте эту ссылку сотруднику. Она одноразовая и действует семь дней.</p>
      <button className="button button-outline" type="button" onClick={async () => {
        try { await navigator.clipboard.writeText(link); setCopied(true); }
        catch { setError("Скопируйте ссылку из поля."); }
      }}>{copied ? "Ссылка скопирована" : "Скопировать приглашение"}</button>
    </div>}
  </form>;
}

export function AcceptAgencyInvitation({ token }: { token: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return <form className="panel stage-form" onSubmit={async (event) => {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    setBusy(true); setError("");
    try {
      await postStage("/api/agency", { action: "accept", email: values.get("email"), password: values.get("password"), token });
      window.location.assign("/agents/login?invited=1");
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Не удалось принять приглашение.");
      setBusy(false);
    }
  }}>
    <label>Рабочий email<input name="email" type="email" autoComplete="username" required maxLength={120} /></label>
    <label>Пароль<input name="password" type="password" autoComplete="new-password" minLength={12} maxLength={128} required /></label>
    {error && <p role="alert" className="form-error">{error}</p>}
    <button className="button button-primary" disabled={busy} type="submit">Принять приглашение</button>
  </form>;
}

export function CopySelectionLink() {
  const [notice, setNotice] = useState("");
  return <div className="order-actions"><button className="button button-outline" type="button" onClick={async () => {
    try { await navigator.clipboard.writeText(location.href); setNotice("Ссылка скопирована."); }
    catch { setNotice("Скопируйте адрес из строки браузера."); }
  }}>Скопировать ссылку</button>
    <button className="button button-soft" type="button" onClick={async () => {
      if (!navigator.share) {
        location.href = `mailto:?subject=${encodeURIComponent("Подборка VIP TOURS")}&body=${encodeURIComponent(location.href)}`;
        return;
      }
      try { await navigator.share({ title:"Подборка VIP TOURS",url:location.href }); }
      catch (error) { if (!(error instanceof Error && error.name === "AbortError")) setNotice("Скопируйте ссылку и отправьте клиенту."); }
    }}>Поделиться подборкой</button><span role="status">{notice}</span></div>;
}

export function CommissionForm({id,percent}:{id:string;percent:number}) {
  const [notice,setNotice] = useState("");
  const [busy,setBusy] = useState(false);
  return <form className="order-actions" onSubmit={async event => {
    event.preventDefault();
    setBusy(true);
    const value = Number(new FormData(event.currentTarget).get("percent"));
    try {
      await postStage("/api/agency",{action:"commission",id,percent:value});
      setNotice(`Сохранено · ${value}% для новых броней`);
    } catch (error) { setNotice(error instanceof Error ? error.message : "Ошибка сохранения"); }
    finally { setBusy(false); }
  }}>
    <label>Комиссия, %<input type="number" min={0} max={100} name="percent" defaultValue={percent} required /></label>
    <button className="button button-outline" disabled={busy}>Сохранить</button>
    <small role="status">{notice}</small>
  </form>;
}
