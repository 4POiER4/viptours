"use client";
import { browserId } from "@/lib/browser-id";

import { useState, type FormEvent } from "react";
import { agencyContentLabels, agencyContentSchema, type AgencyContent, type AgencyContentItem } from "@/lib/agency-content";

export function AgencyContentEditor({ content, revision }: { content: AgencyContent; revision: string }) {
  const [current, setCurrent] = useState(content);
  const [version, setVersion] = useState(revision);
  const [openId, setOpenId] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  function update(patch: Partial<AgencyContent>) {
    setCurrent((previous) => ({ ...previous, ...patch }));
    setNotice("");
  }

  function updateItem(id: string, patch: Partial<AgencyContentItem>) {
    update({ items: current.items.map((item) => item.id === id ? { ...item, ...patch } : item) });
  }

  function addItem() {
    const id = browserId();
    update({ items: [...current.items, { id, kind: "material", title: "", description: "", date: "", link: "", published: false }] });
    setOpenId(id);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice("");
    setError("");
    const form = new FormData(event.currentTarget);
    const items = current.items.map((item) => ({
      ...item, date: String(form.get(`event-date-${item.id}`) ?? ""),
    }));
    const parsed = agencyContentSchema.safeParse({ ...current, items });
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const item = issue.path[0] === "items" ? current.items[Number(issue.path[1])] : undefined;
      if (item) setOpenId(item.id);
      setError(issue.code === "custom" ? issue.message : item ? "Введите название и описание записи (от 3 символов)." : "Введите заголовок и вступительный текст (от 3 символов).");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/admin/agency-content", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: parsed.data, revision: version }),
      });
      const result = await response.json() as { revision?: string; error?: string };
      if (!response.ok || !result.revision) throw new Error(result.error ?? "Не удалось сохранить страницу.");
      setCurrent(parsed.data);
      setVersion(result.revision);
      setNotice("Страница сохранена. Записи со статусом «На сайте» доступны на странице «Агентствам».");
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Не удалось сохранить страницу. Попробуйте ещё раз.");
    } finally {
      setBusy(false);
    }
  }

  return <form className="agency-editor" onSubmit={save} noValidate>
    <fieldset className="panel stage-form" disabled={busy}>
      <h2>Заголовок и вступление</h2>
      <label>Заголовок страницы<input value={current.title} maxLength={100} onChange={(event) => update({ title: event.target.value })} required /></label>
      <label>Вступительный текст<textarea value={current.intro} maxLength={1000} rows={4} onChange={(event) => update({ intro: event.target.value })} required /></label>
      <div className="two-fields">
        <label>Имя куратора<input value={current.curatorName ?? ""} maxLength={100} onChange={(event) => update({ curatorName: event.target.value })} /></label>
        <label>Контакт куратора<input value={current.curatorContact ?? ""} maxLength={150} onChange={(event) => update({ curatorContact: event.target.value })} /></label>
      </div>
    </fieldset>
    <fieldset className="panel stage-form" disabled={busy}>
      <div className="agency-heading">
        <h2>Материалы и мероприятия</h2>
        <button className="button button-outline" type="button" onClick={addItem}>Добавить запись</button>
      </div>
      {!current.items.length && <p className="muted">Добавьте, например, памятку для агентов, вебинар или рекламный тур.</p>}
      {current.items.map((item) => <section className="agency-editor-item" key={item.id}>
        <button className="agency-editor-toggle" type="button" aria-expanded={openId === item.id} aria-controls={`agency-edit-${item.id}`}
          onClick={() => setOpenId(openId === item.id ? "" : item.id)}>
          <strong>{item.title || "Новая запись"}</strong>
          <span>{agencyContentLabels[item.kind]} · {item.published ? "На сайте" : "Черновик"}</span>
        </button>
        <div className="stage-fields" id={`agency-edit-${item.id}`} hidden={openId !== item.id}>
          <div className="two-fields">
            <label>Тип записи<select value={item.kind} onChange={(event) => updateItem(item.id, { kind: event.target.value as AgencyContentItem["kind"] })}>
              {Object.entries(agencyContentLabels).map(([kind, label]) => <option value={kind} key={kind}>{label}</option>)}
            </select></label>
            <label>Видимость<select value={item.published ? "published" : "draft"} onChange={(event) => updateItem(item.id, { published: event.target.value === "published" })}>
              <option value="draft">Черновик</option><option value="published">На сайте</option>
            </select></label>
          </div>
          <label>Название записи<input value={item.title} maxLength={100} onChange={(event) => updateItem(item.id, { title: event.target.value })} required /></label>
          <label>Описание записи<textarea value={item.description} rows={3} maxLength={800} onChange={(event) => updateItem(item.id, { description: event.target.value })} required /></label>
          <div className="two-fields">
            <label>Дата, если известна<input type="date" name={`event-date-${item.id}`} defaultValue={item.date} /></label>
            <label>Ссылка, если есть<input value={item.link} inputMode="url" maxLength={400} placeholder="https://… или /tours" onChange={(event) => updateItem(item.id, { link: event.target.value })} /></label>
          </div>
          <button className="text-link agency-editor-remove" type="button" onClick={() => update({ items: current.items.filter(({ id }) => id !== item.id) })}>Убрать запись из списка</button>
        </div>
      </section>)}
    </fieldset>
    <div className="agency-editor-footer">
      {notice && <p role="status" className="notice">{notice}</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="button button-primary" type="submit" disabled={busy}>{busy ? "Сохраняем…" : "Сохранить страницу"}</button>
    </div>
  </form>;
}
