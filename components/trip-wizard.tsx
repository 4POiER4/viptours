"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";
import { Building2, ChevronLeft, ChevronRight, Compass, Mountain, Waves } from "lucide-react";
import { startingCriteria,tourPlaces, type Tour, type Criteria, defaultCriteria, formats, isDate, queryString, readCriteria } from "@/lib/tours";
import { minskDate } from "@/lib/stage-data";
import { TourDestinationFields } from "./tour-destination-fields";

const steps = ["Отдых", "Маршрут", "Даты", "Туристы"];
const headings = ["Как хотите отдохнуть?", "Откуда и куда?", "Когда удобно?", "Кто едет?"];
const icons = [Waves, Building2, Mountain, Compass];
const storageKey = "viptours-wizard";

const fullDate = new Intl.DateTimeFormat("ru-RU", { dateStyle: "full", timeZone: "UTC" });
const monthFormat = new Intl.DateTimeFormat("ru-RU", { month: "long", year: "numeric", timeZone: "UTC" });

function Calendar({ from, to, select }: { from: string; to: string; select: (day: string) => void }) {
  const [first, setFirst] = useState(() => {
    const base = new Date(`${isDate(from) ? from : defaultCriteria.from}T12:00:00Z`);
    return new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), 1, 12));
  });
  const blanks = (first.getUTCDay() + 6) % 7;
  const count = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  const days = Array.from({ length: count }, (_, day) => new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), day + 1, 12)));

  return (
    <div className="calendar" aria-label="Календарь вылета">
      <div className="calendar-heading">
        <button type="button" className="icon-button" aria-label="Предыдущий месяц" onClick={() => setFirst(new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() - 1, 1, 12)))}><ChevronLeft size={18} /></button>
        <strong aria-live="polite">{monthFormat.format(first)}</strong>
        <button type="button" className="icon-button" aria-label="Следующий месяц" onClick={() => setFirst(new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 1, 12)))}><ChevronRight size={18} /></button>
      </div>
      <div className="calendar-grid">
        {["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"].map((label) => <span className="weekday" key={label}>{label}</span>)}
        {Array.from({ length: blanks }, (_, i) => <span key={`blank-${i}`} />)}
        {days.map((day) => {
          const value = day.toISOString().slice(0, 10);
          const isEdge = value === from || value === to;
          return <button key={value} type="button" className={isEdge ? "calendar-edge" : value > from && value < to ? "calendar-range" : ""}
            disabled={value < minskDate()} aria-label={fullDate.format(day)} aria-pressed={isEdge}
            onClick={() => select(value)}>{day.getUTCDate()}</button>;
        })}
      </div>
    </div>
  );
}

export function TripWizard({items}:{items:Tour[]}) {
  const {cities}=tourPlaces(items);
  const [criteria, setCriteria] = useState<Criteria>(()=>startingCriteria(items));
  const [step, setStep] = useState(0);
  const [error, setError] = useState("");
  const titleRef = useRef<HTMLHeadingElement>(null);
  const moveFocus = useRef(false);

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(storageKey);
      if (!saved) return;
      const { criteria: query, step: savedStep } = JSON.parse(saved);
      if (typeof query === "string" && Number.isInteger(savedStep) && savedStep >= 0 && savedStep < steps.length) {
        const restored = readCriteria(new URLSearchParams(query),items);
        if (restored.from < minskDate()) return;
        const frame = requestAnimationFrame(() => { setCriteria(restored); setStep(savedStep); });
        return () => cancelAnimationFrame(frame);
      }
    } catch { /* Storage is optional for the form to work. */ }
  }, [items]);

  useEffect(() => {
    if (moveFocus.current) titleRef.current?.focus();
  }, [step]);

  function remember(values: Criteria, currentStep: number) {
    try { sessionStorage.setItem(storageKey, JSON.stringify({ criteria: queryString(values), step: currentStep })); }
    catch { /* Keep current answers in memory if storage is unavailable. */ }
  }

  function update(patch: Partial<Criteria>) {
    const updated = { ...criteria, ...patch };
    setCriteria(updated);
    setError("");
    remember(updated, step);
  }

  function goTo(next: number) {
    moveFocus.current = true;
    setError("");
    setStep(next);
    remember(criteria, next);
  }

  function selectFormat(format: (typeof formats)[number]) {
    if (format.value !== criteria.format) {
      update({ format: format.value, country: format.country, destination: "", minNights: format.nights[0], maxNights: format.nights[1] });
    }
  }

  function selectDate(day: string) {
    if (criteria.to) update({ from: day, to: "" });
    else if (day < criteria.from) update({ from: day, to: criteria.from });
    else update({ to: day });
  }

  function advance(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step === 2) {
      if (!isDate(criteria.from) || !isDate(criteria.to) || criteria.to < criteria.from) {
        setError("Укажите период вылета. Конец периода должен быть в тот же день или позже начала.");
        return;
      }
      if (criteria.maxNights < criteria.minNights) {
        setError("Максимум ночей должен быть не меньше минимума.");
        return;
      }
    }
    if (step < steps.length - 1) goTo(step + 1);
    else window.location.assign(`/tours?${queryString(criteria)}`);
  }

  return (
    <section className="wizard" id="trip-wizard" aria-label="Подбор по шагам">
      <ol className="wizard-progress" aria-label="Шаги подбора">
        {steps.map((label, index) => <li key={label} className={index <= step ? "progress-active" : ""}>
          {index < step ? <button type="button" onClick={() => goTo(index)}>{label}</button>
            : <span aria-current={index === step ? "step" : undefined}>{label}</span>}
        </li>)}
      </ol>
      <form className="wizard-form" onSubmit={advance}>
        <h2 ref={titleRef} tabIndex={-1}>{headings[step]}</h2>
        {step === 0 && <fieldset className="format-grid">
          <legend className="sr-only">Формат отдыха</legend>
          {formats.map((format, index) => {
            const Icon = icons[index];
            return <label className={`format-choice${criteria.format === format.value ? " choice-selected" : ""}`} key={format.value}>
              <input type="radio" name="format" value={format.value} checked={criteria.format === format.value} onChange={() => selectFormat(format)} />
              <Icon size={20} aria-hidden="true" /> <span>{format.label}</span>
            </label>;
          })}
        </fieldset>}
        {step === 1 && <div className="step-fields two-fields">
          <label>Город вылета или выезда<select value={criteria.city} onChange={(e) => update({ city: e.target.value as Criteria["city"] })}>
            {cities.map((city) => <option key={city}>{city}</option>)}
          </select></label>
          <TourDestinationFields items={items} initial={{ country: criteria.country, destination: criteria.destination }} onChange={update} />
        </div>}
        {step === 2 && <div className="date-step">
          <Calendar from={criteria.from} to={criteria.to} select={selectDate} />
          <div className="two-fields date-inputs">
            <label>Вылет с<input type="date" value={criteria.from} onChange={(e) => update({ from: e.target.value })} required /></label>
            <label>Вылет по<input type="date" min={criteria.from} value={criteria.to} onChange={(e) => update({ to: e.target.value })} required /></label>
            <label>Ночей от<input type="number" min="0" max="30" value={criteria.minNights} onChange={(e) => update({ minNights: e.target.valueAsNumber || 0 })} required /></label>
            <label>Ночей до<input type="number" min={criteria.minNights} max="30" value={criteria.maxNights} onChange={(e) => update({ maxNights: e.target.valueAsNumber || 0 })} required /></label>
          </div>
        </div>}
        {step === 3 && <div className="step-fields two-fields">
          <label>Взрослые<select value={criteria.adults} onChange={(e) => update({ adults: Number(e.target.value) })}>
            {[1, 2, 3, 4, 5, 6].map((n) => <option key={n}>{n}</option>)}
          </select></label>
          <label>Дети<select value={criteria.children} onChange={(e) => update({ children: Number(e.target.value) })}>
            {[0, 1, 2, 3, 4].map((n) => <option key={n}>{n}</option>)}
          </select></label>
          <label className="full-width">Бюджет на всех, BYN<input type="number" min="0" max="100000" step="1" value={criteria.budget || ""} placeholder="Любой бюджет" onChange={(e) => update({ budget: e.target.valueAsNumber || 0 })} /></label>
        </div>}
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="wizard-actions">
          {step > 0 && <button className="button button-outline" type="button" onClick={() => goTo(step - 1)}>Назад</button>}
          <button className="button button-primary" type="submit">{step === steps.length - 1 ? "Показать туры" : "Продолжить"}</button>
          {step === 0 && <a className="text-link" href={`/tours?edit=1&${queryString(criteria)}`}>Все параметры поиска</a>}
        </div>
      </form>
    </section>
  );
}
