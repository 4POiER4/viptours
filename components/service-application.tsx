"use client";

import { type FormEvent, useState } from "react";
import { ContactFields, PromoField, useStageSubmission } from "./checkout-tools";
import { LocationPicker } from "./location-picker";
import { commonCountries, commonDestinationCities } from "@/lib/locations";
import { minskDate,catalogDocuments, catalogVisas, languages, translationQuote, type CatalogSettings } from "@/lib/stage-data";
import { money } from "@/lib/tours";

function value(form: FormData, key: string) { return String(form.get(key) ?? ""); }

export function ServiceApplication({ service, catalog, agencyId }: {
  service: "visa" | "translation" | "custom" | "feedback"; catalog: CatalogSettings; agencyId?: string;
}) {
  const visas = catalogVisas(catalog);
  const documents = catalogDocuments(catalog);
  const [visa, setVisa] = useState(visas[0]?.id ?? "");
  const [from, setFrom] = useState(languages[0]);
  const [to, setTo] = useState(languages[2]);
  const [items, setItems] = useState<Record<string, number>>(documents[0] ? { [documents[0].id]: 1 } : {});
  const [rush, setRush] = useState(false);
  const [certified, setCertified] = useState(false);
  const [applied, setApplied] = useState<{ code: string; selection: string }>();
  const { busy, error, submit } = useStageSubmission("/api/requests");
  const rows = translationQuote(items, rush, certified, catalog);
  const visaPrice = visas.find(({ id }) => id === visa)?.price ?? 0;
  const selection = service === "visa" ? { service, offer: visa, agencyId } : { service, from, to, items, rush, certified, agencyId };
  const quoteKey = JSON.stringify(selection);

  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    let data: object = selection;
    if (service === "custom") data = {
      service, agencyId, journey: value(form, "journey"), place: value(form, "place"), from: value(form, "from"), to: value(form, "to"),
      adults: Number(form.get("adults")), children: Number(form.get("children")), budget: Number(form.get("budget")), notes: value(form, "notes"),
    };
    if (service === "feedback") data = { service, message: value(form, "message") };
    void submit({ ...data, promo: applied?.selection === quoteKey ? applied.code : "", name: value(form, "name"), contact: value(form, "contact"), acceptedTotal: form.has("acceptedTotal") ? Number(form.get("acceptedTotal")) : service === "visa" ? visaPrice : service === "translation" ? rows.reduce((sum, row) => sum + row.total, 0) : undefined, consent: form.has("consent") });
  }

  return <form className="panel stage-form" onSubmit={send}>
    <h2>{service === "visa" ? "Записаться на консультацию" : service === "translation" ? "Рассчитать перевод" : service === "feedback" ? "Написать нам" : "Уточнить маршрут"}</h2>
    {agencyId && <p className="muted">Заявка для клиента агентства появится в кабинете.</p>}
    {service === "visa" && <>
      <label>Страна и вид визы<select value={visa} onChange={(e) => setVisa(e.target.value)}>
        {[...new Set(visas.map(({ country }) => country))].map((country) => <optgroup key={country} label={country}>
          {visas.filter((option) => option.country === country).map((option) => <option key={option.id} value={option.id}>{option.country} · {option.type}</option>)}
        </optgroup>)}
      </select></label>
      <p className="price-line"><span>Ориентировочная стоимость</span><strong>{money(visaPrice)}</strong></p>
    </>}
    {service === "translation" && <>
      <div className="two-fields">
        <label>Исходный язык<select value={from} onChange={(e) => setFrom(e.target.value)}>{languages.map((language) => <option key={language}>{language}</option>)}</select></label>
        <label>Целевой язык<select value={to} onChange={(e) => setTo(e.target.value)}>{languages.map((language) => <option key={language}>{language}</option>)}</select></label>
      </div>
      <fieldset className="document-list"><legend>Документы</legend>
        {documents.map((document) => <label key={document.id}><span>{document.name}<small>{money(document.price + (rush ? 12 : 0) + (certified ? 15 : 0))} / {document.unit}</small></span>
          <input type="number" aria-label={`${document.name}, количество`} min={0} max={20} value={items[document.id] ?? 0} onChange={(e) => setItems({ ...items, [document.id]: e.target.valueAsNumber || 0 })} />
        </label>)}
      </fieldset>
      <div className="two-fields"><label>Срок<select value={String(rush)} onChange={(e) => setRush(e.target.value === "true")}><option value="false">Стандартный</option><option value="true">Срочный</option></select></label>
      <label className="checkbox-row certification"><input type="checkbox" checked={certified} onChange={(e) => setCertified(e.target.checked)} /><span>Нужно заверение</span></label></div>
      <ul className="quote-lines">{rows.map((row) => <li key={row.id}><span>{row.name} × {row.quantity}</span><strong>{money(row.total)}</strong></li>)}</ul>
      <p className="price-line"><span>Ориентировочный итог</span><strong>{money(rows.reduce((sum, row) => sum + row.total, 0))}</strong></p>
    </>}
    {service === "custom" && <>
      <div className="two-fields">
        <label>Формат<select name="journey"><option value="tour">Индивидуальный тур</option><option value="excursion">Экскурсия</option></select></label>
        <LocationPicker name="place" label="Направление" placeholder="Город или страна" required
          groups={[{ label: "Страны", items: commonCountries }, { label: "Города и курорты", items: commonDestinationCities, matchCountry: true }]} />
      </div>
      <div className="two-fields"><label>С<input name="from" type="date" min={minskDate()} defaultValue={minskDate(14)} required /></label><label>По<input name="to" type="date" min={minskDate()} defaultValue={minskDate(21)} required /></label></div>
      <div className="two-fields"><label>Взрослые<input name="adults" type="number" min={1} max={6} defaultValue={2} required /></label><label>Дети<input name="children" type="number" min={0} max={4} defaultValue={0} required /></label></div>
      <label>Бюджет на поездку, BYN<input name="budget" type="number" min={0} max={100000} /></label>
      <label>Пожелания<textarea name="notes" maxLength={500} placeholder="Что важно учесть в поездке" rows={3} /></label>
    </>}
    {service === "feedback" && <label>Сообщение<textarea name="message" minLength={8} maxLength={500} rows={4} required /></label>}
    <ContactFields kind={service === "visa" ? "phone" : "any"} />
    {(service === "visa" || service === "translation") && <PromoField path="/api/requests/quote" data={selection} update={(code) => setApplied({ code, selection: quoteKey })} />}
    {error && <p className="form-error" role="alert">{error}</p>}
    <button className="button button-primary" disabled={busy} type="submit">{busy ? "Отправляем…" : "Отправить заявку"}</button>
  </form>;
}
