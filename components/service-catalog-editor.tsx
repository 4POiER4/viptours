"use client";

import { useState, type FormEvent } from "react";
import { browserId } from "@/lib/browser-id";
import { serviceCatalogSections, serviceImageCount, serviceImageIds, serviceImageLimit, serviceImageUrl, type ServiceCatalogItem, type ServiceCatalogSection } from "@/lib/service-catalog";
import { postStage } from "./checkout-tools";

export function ServiceCatalogEditor({ section, items }: { section: ServiceCatalogSection; items: ServiceCatalogItem[] }) {
  const [rows, setRows] = useState(items);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const addLabel = { insuranceTypes: "Добавить вид страховки", events: "Добавить мероприятие", venues: "Добавить площадку" }[section];

  function change(update: ServiceCatalogItem[]) {
    setRows(update);
    setNotice("");
  }

  async function uploadImages(row: ServiceCatalogItem, files: File[]) {
    setError("");
    setNotice("");
    if (files.length > serviceImageCount - serviceImageIds(row).length) {
      setError(`В одной карточке может быть до ${serviceImageCount} фото. Выберите меньше файлов.`);
      return;
    }
    setBusy(true);
    const uploaded: string[] = [];
    const problems: string[] = [];
    try {
      for (const file of files) {
        try {
          if (file.size > serviceImageLimit) throw new Error("размер превышает 5 МБ");
          const response = await fetch("/api/admin/service-images", {
            method: "POST",
            headers: { "Content-Type": file.type || "application/octet-stream" },
            body: file,
          });
          const result = await response.json() as { imageId?: string; error?: string };
          if (!response.ok || !result.imageId) throw new Error(result.error ?? "не удалось загрузить фото");
          uploaded.push(result.imageId);
        } catch (problem) {
          problems.push(`${file.name}: ${problem instanceof Error ? problem.message : "не удалось загрузить фото"}`);
        }
      }
      if (uploaded.length) {
        setRows((current) => current.map((item) => item.id === row.id
          ? { ...item, imageId: undefined, imageIds: [...serviceImageIds(item), ...uploaded] } : item));
        setNotice("Фото загружены. Нажмите «Сохранить изменения».");
      }
      if (problems.length) setError(problems.join(" · "));
    } finally {
      setBusy(false);
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await postStage("/api/admin/catalog", { section, [section]: rows });
      setNotice("Изменения сохранены. На сайте видны только опубликованные карточки.");
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Не удалось сохранить изменения.");
    } finally {
      setBusy(false);
    }
  }

  return <form className="panel stage-form" onSubmit={save}>
    <h2>{serviceCatalogSections[section]}</h2>
    <p>Чтобы показать карточку на сайте, отметьте «Показывать на сайте» и сохраните изменения.</p>
    {!rows.length && <p>В этом разделе пока нет карточек.</p>}
    {rows.map((row, index) => {
      const photos = serviceImageIds(row);
      const field = (value: Partial<ServiceCatalogItem>) => change(rows.map((item) => item.id === row.id ? { ...item, ...value } : item));
      return <fieldset className="stage-fields" key={row.id} disabled={busy}>
        <legend>{row.title || `Новая карточка ${index + 1}`}</legend>
        <label>Название<input value={row.title} onChange={(event) => field({ title: event.target.value })} minLength={2} maxLength={100} required /></label>
        <label>Описание<textarea value={row.description} onChange={(event) => field({ description: event.target.value })} minLength={3} maxLength={1500} rows={3} required /></label>
        {section !== "insuranceTypes" && <label>{section === "venues" ? "Город и адрес" : "Место проведения"}<input value={row.location ?? ""} onChange={(event) => field({ location: event.target.value })} maxLength={200} /></label>}
        {section === "events" && <label>Дата мероприятия<input type="date" value={row.date ?? ""} onChange={(event) => field({ date: event.target.value })} /></label>}
        {section !== "venues" && <div className="stage-fields">
          <label>Фото (JPG, PNG или WebP, до 5 МБ каждое)<input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={photos.length >= serviceImageCount} onChange={(event) => {
            const files = Array.from(event.currentTarget.files ?? []);
            event.currentTarget.value = "";
            if (files.length) void uploadImages(row, files);
          }} /></label>
          <p className="muted">Фото: {photos.length} из {serviceImageCount}. Первое фото будет обложкой.</p>
          {!!photos.length && <ul className="service-catalog-editor-gallery" aria-label="Загруженные фото">
            {photos.map((id, position) => <li key={id}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="service-catalog-preview" src={serviceImageUrl(id)} alt={`Предпросмотр фото ${position + 1}`} />
              {position === 0 ? <small>Обложка</small> : <button className="button button-outline" type="button"
                aria-label={`Сделать фото ${position + 1} обложкой`}
                onClick={() => field({ imageId: undefined, imageIds: [id, ...photos.filter((photo) => photo !== id)] })}>На обложку</button>}
              <button className="button button-outline" type="button" aria-label={`Убрать фото ${position + 1}`}
                onClick={() => field({ imageId: undefined, imageIds: photos.filter((photo) => photo !== id) })}>Убрать фото</button>
            </li>)}
          </ul>}
        </div>}
        <label className="checkbox-row"><input type="checkbox" checked={row.published} onChange={(event) => field({ published: event.target.checked })} /><span>Показывать на сайте</span></label>
        <div><button className="button button-outline" type="button" onClick={() => change(rows.filter((item) => item.id !== row.id))}>Убрать карточку</button></div>
      </fieldset>;
    })}
    {error && <p className="form-error" role="alert">{error}</p>}
    {notice && <p className="notice" role="status">{notice}</p>}
    <div className="order-actions">
      <button className="button button-outline" type="button" disabled={busy || rows.length >= 100} onClick={() => change([...rows, { id: browserId(), title: "", description: "", published: false }])}>{addLabel}</button>
      <button className="button button-primary" type="submit" disabled={busy}>{busy ? "Сохраняем…" : "Сохранить изменения"}</button>
    </div>
  </form>;
}
