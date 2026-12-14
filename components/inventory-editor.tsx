"use client";
import { browserId } from "@/lib/browser-id";

import {useState,type FormEvent} from "react";
import {busTours, excursionPhotos, type CatalogSettings} from "@/lib/stage-data";
import {countries, tours} from "@/lib/tours";
import {hotels, hotelMeals} from "@/lib/hotels";
import {contentSections} from "@/lib/catalog-editor";
import {postStage} from "./checkout-tools";

type Section="packages"|"busTrips"|"properties";
type Row=Record<string,string|string[]|number>;
type Field=[string,string,("date"|"lines"|"long"|"number"|Record<string,string>)?,number?,number?];
const common:Field[]=[["name","Название"],["city","Город"],["country","Страна"],["price","Цена, BYN","number",1,100000]];
const image:Field[]=[["image","Фото",excursionPhotos],["imageAlt","Описание фотографии"]];
const fields:Record<Section,Field[]>={
  packages:[...common,["childPrice","Детский тариф, BYN","number",0,100000],["capacity","Всего мест","number",0,500],
    ["departure","Дата выезда","date"],["nights","Ночей","number",0,30],["place","Направление в карточке"],
    ["destinations","Города назначения","lines"],["format","Формат",{sea:"Море",city:"Города",weekend:"Выходные"}],
    ["hotel","Отель"],["rating","Рейтинг отеля","number",0,5],["meals","Питание",{"":"Не указано",breakfast:"Завтрак",half:"Полупансион",all:"Всё включено"}],
    ["tag","Метка"],...image,["summary","Описание","long"],["included","Включено в стоимость","lines"]],
  busTrips:[...common,["date","Дата выезда","date"],["days","Дней","number",1,60],["capacity","Всего мест","number",0,500],["photo","Фото",excursionPhotos],
    ["route","Маршрут через запятую, включая возвращение","long"],["itinerary","Программа по пунктам","lines"],["includes","Включено в стоимость","long"]],
  properties:[...common,["stars","Звёзды",{"3":"3 ★","4":"4 ★","5":"5 ★"}],["meal","Питание",hotelMeals],...image,["amenities","Удобства","lines"]],
};

export function InventoryEditor({section,catalog}:{section:Section;catalog:CatalogSettings}){
  const [rows,setRows]=useState<Row[]>(()=>section==="packages"?(catalog.packages??tours).map(t=>({...t,capacity:t.capacity??24,country:countries.find(c=>c.value===t.country)?.label??t.country})):
    section==="properties"?(catalog.properties??hotels).map(h=>({...h,price:catalog.hotelPrices?.[h.slug]??h.price})):
    (catalog.busTrips??busTours).map(t=>({capacity:28,...t,route:t.route.replaceAll(" → ",", ")})));
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [saved,setSaved]=useState(false);
  async function save(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    const data=new FormData(e.currentTarget);
    const list=rows.map(({slug})=>{
      const record:Row={slug};
      for(const [key,,kind] of fields[section]){
        const v=String(data.get(slug+"_"+key)??"").trim();
        if(!v && ["hotel","rating","meals"].includes(key)) continue;
        record[key]=kind==="number"||key==="stars"?Number(v):kind==="lines"?v.split("\n").map(line=>line.trim()).filter(Boolean):
          key==="route"?v.split(/[,→]/).map(city=>city.trim()).filter(Boolean).join(" → "):
          key==="country"&&section==="packages"?countries.slice(1).find(c=>c.label.toLowerCase()===v.toLowerCase())?.value??v:v;
      }
      return record;
    });
    setBusy(true);setError("");setSaved(false);
    try {await postStage("/api/admin/catalog",{section,[section]:list});setSaved(true);
      setRows(rows.map((r,i)=>({...r,name:list[i].name})));
    } catch(err){setError(err instanceof Error?err.message:"Ошибка сохранения");}
    finally{setBusy(false);}
  }
  return <form className="panel stage-fields inventory" onSubmit={save} onChange={()=>setSaved(false)}
    onInvalid={e=>{const el=(e.target as HTMLElement).closest("details");if(el) el.open=true;}}>
    <h2>{contentSections[section]} · {rows.length}</h2>
    <p>{section==="properties"?"Цена за номер за ночь.":"Цена за взрослого. Указывайте общую вместимость выезда с учётом уже занятых мест."} Изменения появятся на сайте после публикации.</p>
    {rows.map(row=><details key={String(row.slug)} open={!row.name}>
      <summary>{row.name||"Новая карточка"}</summary>
      <div className="inventory-grid">{fields[section].map(([key,label,kind,min,max])=>{
        const attr={name:row.slug+"_"+key,defaultValue:Array.isArray(row[key])?row[key].join("\n"):row[key]??"",required:!["meals","hotel","rating","destinations"].includes(key)};
        return <label key={key} className={kind==="long"||kind==="lines"?"wide":""}>{label}{kind==="lines"?" · каждый с новой строки":""}
          {typeof kind==="object"?<select {...attr}>{Object.entries(kind).map(([v,name])=><option key={v} value={v}>{name}</option>)}</select>:
            kind==="lines"||kind==="long"?<textarea {...attr} rows={3} minLength={kind==="lines"?2:3} maxLength={1500}/>:<input {...attr} type={kind??"text"} min={min} max={max} minLength={2} maxLength={100} step={key==="rating"?0.1:undefined}/>}
        </label>;
      })}</div>
      <button type="button" className="button button-outline" onClick={()=>{if(confirm("Убрать карточку из каталога при следующей публикации?")){setRows(rows.filter(r=>r.slug!==row.slug));setSaved(false);}}}>Убрать из каталога</button>
    </details>)}
    <button className="button button-outline" disabled={rows.length>=100} type="button" onClick={()=>{setRows([...rows,{slug:browserId()}]);setSaved(false);}}>Добавить карточку</button>
    {error&&<p role="alert" className="form-error">{error}</p>}{saved&&<p role="status">Изменения опубликованы.</p>}
    <button className="button button-primary" disabled={busy}>Опубликовать изменения</button>
  </form>;
}
