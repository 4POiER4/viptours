"use client";

import { type FormEvent, useState } from "react";
import { activeCouponList, documents, excursions, serviceLabels, testCoupon, visaOptions, type CatalogSettings } from "@/lib/stage-data";
import { hotels } from "@/lib/hotels";
import { postStage } from "./checkout-tools";

const priceField = (form: FormData, key: string) => Number(form.get(key));
const textField = (form: FormData, key: string) => String(form.get(key) ?? "");

export function CatalogEditor({ catalog, agencyChoices }: { catalog: CatalogSettings; agencyChoices: {id:string;name:string}[] }) {
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [coupons, setCoupons] = useState(() => activeCouponList(catalog));
  const [selected, setSelected] = useState(testCoupon.code);
  const promo = coupons[selected] ?? { ...testCoupon, code: "" };
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true); setNotice(""); setError("");
    try {
      const current = { ...promo, code: textField(form, "code").trim().toUpperCase(), active: form.has("active"), audience: textField(form, "audience") as typeof promo.audience, agencyId: textField(form, "agencyId"),
        mode: textField(form, "mode") as typeof promo.mode, value: priceField(form, "value"), minimum: priceField(form, "minimum"), starts: textField(form, "starts"), ends: textField(form, "ends"),
        limit: priceField(form, "limit"), services: form.getAll("services").map(String) };
      await postStage("/api/admin/catalog", {
        banner: textField(form, "banner"), about: textField(form, "about"), contacts: textField(form, "contacts"),
        flightMarkup: priceField(form, "flightMarkup"),
        visaPrices: Object.fromEntries(visaOptions.map(({ id }) => [id, priceField(form, id)])),
        hotelPrices: Object.fromEntries(hotels.map(({ slug }) => [slug, priceField(form, `hotel-${slug}`)])),
        translationPrices: Object.fromEntries(documents.map(({ id }) => [id, priceField(form, id)])),
        excursionPrices: Object.fromEntries(excursions.map(({ slug }) => [slug, priceField(form, `${slug}-price`)])),
        excursionSeats: Object.fromEntries(excursions.map(({ slug }) => [slug, priceField(form, `${slug}-seats`)])),
        excursionDates: Object.fromEntries(excursions.map(({ slug }) => [slug, [...new Set(textField(form, `${slug}-dates`).split(",").map((date) => date.trim()).filter(Boolean))]])),
        excursionTitles: Object.fromEntries(excursions.map(({ slug }) => [slug, textField(form, `${slug}-name`)])),
        promo: current,
      });
      setCoupons({ ...coupons, [current.code]: current });
      setSelected(current.code);
      setNotice("Изменения опубликованы в вашей тестовой области.");
    } catch (problem) { setError(problem instanceof Error ? problem.message : "Стенд не сохранил настройки."); }
    finally { setBusy(false); }
  }

  return <form className="panel stage-form catalog-editor" onSubmit={save}>
    <h2>Страницы и тарифы</h2>
    <details open><summary>Контент сайта</summary><div className="stage-fields">
      <label>Текст баннера на главной<input name="banner" defaultValue={catalog.banner} maxLength={180} /></label>
      <label>О компании<textarea name="about" defaultValue={catalog.about} maxLength={1500} rows={3} required /></label>
      <label>Контакты<textarea name="contacts" defaultValue={catalog.contacts} maxLength={1000} rows={3} required /></label>
    </div></details>
    <details><summary>Отели и цены</summary><div className="two-fields">{hotels.map((hotel) => <label key={hotel.slug}>{hotel.name} · BYN за ночь<input type="number" name={`hotel-${hotel.slug}`} min={1} max={100000} defaultValue={catalog.hotelPrices?.[hotel.slug] ?? hotel.price} required /></label>)}</div></details>
    <details><summary>Авиабилеты</summary><label>Сервисный сбор для тестовых рейсов<select name="flightMarkup" defaultValue={catalog.flightMarkup ?? 10}><option value="10">10%</option><option value="15">15%</option></select></label></details>
    <details><summary>Тарифы виз и переводов</summary><div className="stage-fields">
      <div className="two-fields">{visaOptions.map((option) => <label key={option.id}>{option.country} · {option.type}<input type="number" name={option.id} min={1} max={100000} defaultValue={catalog.visaPrices[option.id] ?? option.price} required /></label>)}</div>
      <div className="two-fields">{documents.map((document) => <label key={document.id}>{document.name} · BYN за {document.unit}<input type="number" name={document.id} min={1} max={100000} defaultValue={catalog.translationPrices[document.id] ?? document.price} required /></label>)}</div>
    </div></details>
    <details><summary>Экскурсии, цены и места</summary><div className="stage-fields">{excursions.map((item) => <fieldset className="stage-fields" key={item.slug}>
      <legend>{item.name}</legend><label>Название<input name={`${item.slug}-name`} defaultValue={catalog.excursionTitles?.[item.slug] ?? item.name} maxLength={90} required /></label>
      <div className="two-fields"><label>Цена, BYN<input type="number" name={`${item.slug}-price`} min={1} max={100000} defaultValue={catalog.excursionPrices[item.slug] ?? item.price} required /></label>
      <label>Мест на дату<input type="number" name={`${item.slug}-seats`} min={1} max={300} defaultValue={catalog.excursionSeats[item.slug] ?? item.seats} required /></label></div>
      <label>Даты ГГГГ-ММ-ДД через запятую<input name={`${item.slug}-dates`} defaultValue={(catalog.excursionDates[item.slug] ?? item.dates).join(", ")} maxLength={170} required /></label>
    </fieldset>)}</div></details>
    <details><summary>Промокоды и условия акций</summary><div className="stage-fields">
      <label>Редактировать промокод<select value={selected} onChange={(event) => setSelected(event.target.value)}>{Object.values(coupons).map((item) => <option value={item.code} key={item.code}>{item.code}{item.active ? "" : " · отключён"}</option>)}<option value="">Новый промокод</option></select></label>
      <fieldset className="stage-fields" key={selected}>
      <div className="two-fields"><label>Код<input name="code" defaultValue={promo.code} maxLength={30} required /></label><label>Аудитория<select name="audience" defaultValue={promo.audience}><option value="all">Все</option><option value="public">Туристы</option><option value="agent">Турагенты</option></select></label></div>
      <label>Агентство<select name="agencyId" defaultValue={promo.agencyId}><option value="">Все агентства</option>{agencyChoices.map(({id,name}) => <option value={id} key={id}>{name}</option>)}</select></label>
      <div className="two-fields"><label>Тип скидки<select name="mode" defaultValue={promo.mode}><option value="percent">Процент</option><option value="fixed">Фиксированная, BYN</option></select></label><label>Размер скидки<input name="value" type="number" min={1} max={100000} defaultValue={promo.value} required /></label></div>
      <div className="two-fields"><label>Начало<input name="starts" type="date" defaultValue={promo.starts} required /></label><label>Окончание<input name="ends" type="date" defaultValue={promo.ends} required /></label></div>
      <div className="two-fields"><label>Лимит применений<input name="limit" type="number" min={1} max={10000} defaultValue={promo.limit} required /></label><label>Минимальный заказ, BYN<input name="minimum" type="number" min={0} max={100000} defaultValue={promo.minimum} required /></label></div>
      <fieldset className="file-list"><legend>Услуги — пустой список действует для всех</legend>{Object.entries(serviceLabels).filter(([id]) => !["feedback", "custom"].includes(id)).map(([id, label]) => <label className="checkbox-row" key={id}><input type="checkbox" name="services" value={id} defaultChecked={promo.services.includes(id)} /><span>{label}</span></label>)}</fieldset>
      <label className="checkbox-row"><input name="active" type="checkbox" defaultChecked={promo.active} /><span>Промокод активен</span></label>
    </fieldset></div></details>
    {notice && <p role="status" className="notice">{notice}</p>}{error && <p className="form-error" role="alert">{error}</p>}
    <button className="button button-primary" disabled={busy} type="submit">Опубликовать на стенде</button>
  </form>;
}
