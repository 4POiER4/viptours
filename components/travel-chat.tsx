"use client";


import { LiveChat } from "./live-chat";
import { useRef, type FormEvent, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { MessageCircle, X } from "lucide-react";
import { busTours as buses, type CatalogSettings, minskDate } from "@/lib/stage-data";
import { startingCriteria,tourPlaces, tours, defaultCriteria, findTours, money, queryString, shortDate, totalPrice, type Criteria } from "@/lib/tours";

const services = [
  ["Туры", "tour"], ["Автобусные туры", "bus"], ["Авиабилеты", "/flights"], ["Отели", "/hotels"], ["Экскурсии", "/excursions"],
  ["Визы", "/visas"], ["Переводы", "/translations"], ["Индивидуальный тур", "/custom-travel"],
];

export function TravelChat({delay,packages=tours,busTrips:busTours=buses}:{delay:number} & Pick<CatalogSettings,"packages"|"busTrips">) {
  const {countries,cities}=tourPlaces(packages);
  const initial=startingCriteria(packages);
  const busFrom=busTours.find(t=>t.date>=minskDate())?.date??minskDate(14);
  const busTo=new Date(Date.parse(busFrom)+14*86400000).toISOString().slice(0,10);
  const path = usePathname();
  const [live,setLive]=useState(false);
  const memory=useRef("");
  function history(){
    try{return [sessionStorage.getItem("vip-campaign"),sessionStorage.getItem("vip-dialog")||memory.current].filter(Boolean).join("\n").slice(-950);}
    catch{return memory.current.slice(-950);}
  }
  const [open, setOpen] = useState(false);
  const [greeting, setGreeting] = useState(false);
  const [mode, setMode] = useState<"tour" | "bus" | "">("");
  const [matches, setMatches] = useState<{name:string;date:string;price:number;path:string;photo:string;hotel?:string}[] | null>(null);
  const publicPage = !/^\/(agents\/|admin|orders|request-status)/.test(path ?? "");

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if(!publicPage)return;
    const ad=(params.get("ad_id")||params.get("utm_content")||params.get("qr")||params.get("start")||"").slice(0,120);
    const click=["gclid","yclid","fbclid","ttclid"].find(k=>params.has(k));
    const label=[params.get("utm_source"),params.get("utm_medium"),params.get("utm_campaign")].filter(Boolean).join(" / ");
    const campaign = [label.slice(0,ad?154-ad.length:160),ad?"ad="+ad:null].filter(Boolean).join(" / ");
    try { if (campaign||click) {
      sessionStorage.setItem("vip-campaign",campaign||"Неизвестно");
      const touches=JSON.parse(sessionStorage.getItem("vip-touches")||"[]");
      const item={campaign:campaign||"Неизвестно",click:click?(click+"="+params.get(click)).slice(0,150):"",qr:(params.get("qr")||"").slice(0,80),at:new Date().toISOString()};
      if(touches.at(-1)?.campaign!==item.campaign||touches.at(-1)?.click!==item.click||touches.at(-1)?.qr!==item.qr)touches.push(item);
      sessionStorage.setItem("vip-touches",JSON.stringify(touches.length>12?[touches[0],...touches.slice(-11)]:touches));
    } } catch { /* Optional attribution. */ }
  },[path,publicPage]);

  useEffect(() => {
    if (!publicPage || open || !delay) return;
    let seen = false;
    try { seen = sessionStorage.getItem("viptours-chat-greeted") === "yes"; } catch { /* Optional local preference. */ }
    if (seen) return;
    const timer = setTimeout(() => setGreeting(true), delay * 1000);
    return () => clearTimeout(timer);
  }, [open, publicPage, delay]);

  if (!publicPage) return null;

  function dismiss() {
    setOpen(false);
    setGreeting(false);
    try { sessionStorage.setItem("viptours-chat-greeted", "yes"); } catch { /* Optional local preference. */ }
  }

  function remember(line:string, selected = false) {
    memory.current=(memory.current+"\n"+line).slice(-1500);
    try {
      const prev = sessionStorage.getItem("vip-dialog") ?? "";
      sessionStorage.setItem("vip-dialog",(prev+"\n"+line).trim().slice(-1500));
      if (selected) sessionStorage.setItem("vip-chat-target","yes");
    } catch { /* Chat remains available without storage. */ }
  }
  function follow(label:string) {
    remember(label,true);
    dismiss();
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
    const place = String(form.get("place") ?? "");
    const when = mode === "tour" ? countries.find(item => item.value === country)?.label : place || "Все направления";
    remember(`${mode === "tour" ? "Туры" : "Автобус"} · ${city} → ${when} · ${from} — ${to} · чел. ${adults} · ${budget || "любой бюджет"} BYN`);
    if (mode === "bus") {
      setMatches(busTours.filter((item) => item.city === city && (!place || item.route.split(" → ").slice(1,-1).includes(place)) && item.date >= from && item.date <= to && (!budget || item.price * adults <= budget)).slice(0, 5)
        .map((item) => ({ name: item.name, date: item.date, price: item.price * adults, photo:item.photo, path: `/bus-tours/${item.slug}?adults=${adults}` })));
    } else {
      const criteria: Criteria = { ...defaultCriteria, format:"any", country, city, from, to, adults, budget, minNights:0, maxNights:30 };
      setMatches(findTours(criteria,packages).slice(0, 5).map((tour) => ({ name: tour.name, photo:tour.image, hotel:tour.hotel, date: tour.departure, price: totalPrice(tour, adults, 0), path:`/tours/${tour.slug}?${queryString(criteria)}` })));
    }
  }

  return <aside className="travel-chat" aria-label="Помощник по подбору">
    {<section hidden={!open} className="chat-panel panel" aria-label="Чат VIP TOURS">
      <header><strong>Помощник VIP TOURS</strong><button className="icon-button" type="button" aria-label="Закрыть чат" onClick={dismiss}><X size={18} /></button></header>
      {!live&&<><p className="chat-greeting">Здравствуйте! Что вас интересует?</p>
      <div className="chat-options">{services.map(([label, target]) => target.startsWith("/")
        ? <a key={target} className="button button-soft" href={target} onClick={()=>follow(label)}>{label}</a>
        : <button key={target} type="button" className={`button ${mode === target ? "button-primary" : "button-soft"}`} onClick={() => { setMode(target as "tour" | "bus"); setMatches(null); }}>{label}</button>)}</div>
      {mode && <form key={mode} className="chat-form" onSubmit={search} onChange={()=>setMatches(null)}>
        <div className="two-fields"><label>Отправление<select name="city" defaultValue={mode==="bus"?busTours[0]?.city:initial.city}>{(mode==="bus"?[...new Set(busTours.map(i=>i.city))]:cities).map(c=><option key={c}>{c}</option>)}</select></label>
        {mode === "tour" ? <label>Страна<select name="country" defaultValue={initial.country}>{countries.map(({value,label}) => <option key={value} value={value}>{label}</option>)}</select></label> : <label>Участники<input name="adults" type="number" min={1} max={6} defaultValue={2} required /></label>}</div>
        {mode === "bus" && <label>Направление<select name="place"><option value="">Любое</option>
          {[...new Set(busTours.flatMap(item=>item.route.split(" → ").slice(1,-1)))].map(city => <option key={city}>{city}</option>)}
        </select></label>}
        <div className="two-fields"><label>С<input name="from" type="date" min={minskDate()} defaultValue={mode==="bus"?busFrom:initial.from} required /></label><label>По<input name="to" type="date" min={minskDate()} defaultValue={mode==="bus"?busTo:initial.to} required /></label></div>
        <div className="two-fields">{mode === "tour" && <label>Взрослые<input name="adults" type="number" min={1} max={6} defaultValue={2} required /></label>}<label>До, BYN<input name="budget" type="number" min={0} defaultValue={5000} /></label></div>
        <button className="button button-primary" type="submit">Показать варианты</button>
      </form>}
      {matches && <div aria-live="polite">{matches.length ? <><p className="chat-greeting">Демонстрационные предложения. Итог за группу.</p>
        {matches.map(item => <a className="chat-result" key={item.path} href={item.path} onClick={()=>follow(item.name)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={item.photo} alt="" width={68} height={72} />
          <span><strong className="text-link">{item.name}</strong>{item.hotel && <small>{item.hotel}</small>}<small>{shortDate(item.date)} · {money(item.price)}</small></span>
        </a>)}</> : <p className="chat-greeting">Подходящих предложений нет. Измените даты или бюджет.</p>}</div>}
      </>}
      <LiveChat live={live} active={open} connect={()=>setLive(true)} back={()=>setLive(false)} history={history} remember={remember} topic={mode==="bus"?"Автобус":mode==="tour"?"Тур":""}/>
      <a className="text-link" href="/contacts/feedback" onClick={()=>follow("Обратный звонок")}>Заказать обратный звонок</a>
    </section>}
    {greeting && !open && <div className="chat-nudge"><button type="button" onClick={() => { setGreeting(false); setOpen(true); }}>Помочь с подбором?</button><button type="button" aria-label="Закрыть приветствие" onClick={dismiss}><X size={16} /></button></div>}
    <button className="chat-trigger" type="button" aria-expanded={open} aria-label={open ? "Свернуть помощника" : "Помощник VIP TOURS"} onClick={() => open ? dismiss() : setOpen(true)}><MessageCircle size={23} /></button>
  </aside>;
}
