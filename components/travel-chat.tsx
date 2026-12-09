"use client";


import { type FormEvent, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { MessageCircle, X } from "lucide-react";
import { busTours } from "@/lib/stage-data";
import { countries, defaultCriteria, findTours, money, queryString, shortDate, totalPrice, type Criteria } from "@/lib/tours";

const services = [
  ["Туры", "tour"], ["Автобусные туры", "bus"], ["Авиабилеты", "/flights"], ["Отели", "/hotels"], ["Экскурсии", "/excursions"],
  ["Визы", "/visas"], ["Переводы", "/translations"], ["Индивидуальный тур", "/custom-travel"],
];

export function TravelChat() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [greeting, setGreeting] = useState(false);
  const [mode, setMode] = useState<"tour" | "bus" | "">("");
  const [matches, setMatches] = useState<{name:string;date:string;price:number;path:string}[] | null>(null);
  const publicPage = !/^\/(agents|admin|orders|request-status)(\/|$)/.test(path ?? "");

  useEffect(() => {
    if (!publicPage || open) return;
    let seen = false;
    try { seen = sessionStorage.getItem("viptours-chat-greeted") === "yes"; } catch { /* Optional local preference. */ }
    if (seen) return;
    const timer = setTimeout(() => setGreeting(true), 18000);
    return () => clearTimeout(timer);
  }, [open, publicPage]);

  if (!publicPage) return null;

  function dismiss() {
    setOpen(false);
    setGreeting(false);
    try { sessionStorage.setItem("viptours-chat-greeted", "yes"); } catch { /* Optional local preference. */ }
  }

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const country = String(form.get("country") ?? "any") as Criteria["country"];
    const city = String(form.get("city") ?? "Минск") as Criteria["city"];
    const from = String(form.get("from"));
    const to = String(form.get("to"));
    const adults = Number(form.get("adults"));
    const budget = Number(form.get("budget"));
    if (mode === "bus") {
      setMatches(busTours.filter((item) => item.city === city && item.date >= from && item.date <= to && (!budget || item.price * adults <= budget)).slice(0, 5)
        .map((item) => ({ name: item.name, date: item.date, price: item.price * adults, path: `/bus-tours/${item.slug}` })));
    } else {
      const criteria: Criteria = { ...defaultCriteria, format:"any", country, city, from, to, adults, budget, minNights:0, maxNights:30 };
      setMatches(findTours(criteria).slice(0, 5).map((tour) => ({ name: tour.name, date: tour.departure, price: totalPrice(tour, adults, 0), path:`/tours/${tour.slug}?${queryString(criteria)}` })));
    }
  }

  return <aside className="travel-chat" aria-label="Помощник по подбору">
    {open && <section className="chat-panel panel" aria-label="Чат VIP TOURS">
      <header><strong>Помощник VIP TOURS</strong><button className="icon-button" type="button" aria-label="Закрыть чат" onClick={dismiss}><X size={18} /></button></header>
      <p className="chat-greeting">Здравствуйте! Что вас интересует?</p>
      <div className="chat-options">{services.map(([label, target]) => target.startsWith("/")
        ? <a key={target} className="button button-soft" href={target} onClick={dismiss}>{label}</a>
        : <button key={target} type="button" className={`button ${mode === target ? "button-primary" : "button-soft"}`} onClick={() => { setMode(target as "tour" | "bus"); setMatches(null); }}>{label}</button>)}</div>
      {mode && <form className="chat-form" onSubmit={search}>
        <div className="two-fields"><label>Отправление<select name="city"><option>Минск</option><option>Брест</option><option>Гродно</option></select></label>
        {mode === "tour" ? <label>Страна<select name="country" defaultValue="turkey">{countries.map(({value,label}) => <option key={value} value={value}>{label}</option>)}</select></label> : <label>Участники<input name="adults" type="number" min={1} max={9} defaultValue={2} required /></label>}</div>
        <div className="two-fields"><label>С<input name="from" type="date" defaultValue="2027-06-14" required /></label><label>По<input name="to" type="date" defaultValue="2027-06-21" required /></label></div>
        <div className="two-fields">{mode === "tour" && <label>Взрослые<input name="adults" type="number" min={1} max={6} defaultValue={2} required /></label>}<label>До, BYN<input name="budget" type="number" min={0} defaultValue={5000} /></label></div>
        <button className="button button-primary" type="submit">Показать варианты</button>
      </form>}
      {matches && <div aria-live="polite">{matches.length ? <ul className="quote-lines">{matches.map((item) => <li key={item.path}><span><a className="text-link" href={item.path} onClick={dismiss}>{item.name}</a><br />{shortDate(item.date)}</span><strong>{money(item.price)}</strong></li>)}</ul> : <p className="chat-greeting">Подходящих предложений нет. Измените даты или бюджет.</p>}</div>}
      <a className="text-link" href="/contacts/feedback" onClick={dismiss}>Обратиться к сотруднику</a>
    </section>}
    {greeting && !open && <button className="chat-nudge" type="button" onClick={() => { setGreeting(false); setOpen(true); }}>Помочь с подбором?</button>}
    <button className="chat-trigger" type="button" aria-expanded={open} aria-label={open ? "Свернуть помощника" : "Помощник VIP TOURS"} onClick={() => open ? dismiss() : setOpen(true)}><MessageCircle size={23} /></button>
  </aside>;
}
