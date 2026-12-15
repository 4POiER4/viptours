"use client";
import { browserId } from "@/lib/browser-id";

import { useState, type FormEvent } from "react";
import { contentSections } from "@/lib/catalog-editor";
import { activeCouponList, catalogDocuments, catalogVisas, catalogExcursions, excursionPhotos, serviceLabels, testCoupon, type CatalogSettings, type Coupon, type TranslationDocument } from "@/lib/stage-data";
import { hotels as defaults } from "@/lib/hotels";
import { postStage } from "./checkout-tools";

type Section = Exclude<keyof typeof contentSections, import("@/lib/service-catalog").ServiceCatalogSection>;
const price = (form: FormData, key: string) => Number(form.get(key));
const text = (form: FormData, key: string) => String(form.get(key) ?? "");

function ScheduleFields({ slug, dates }: { slug: string; dates: string[] }) {
  const [rows, setRows] = useState(() => dates.map((date, index) => ({ id: String(index), date })));
  return <div className="stage-fields">
    {rows.map(({ id, date }, index) => <div className="two-fields" key={id}>
      <label>Дата {index + 1}<input type="date" name={`${slug}-dates`} defaultValue={date} required /></label>
      {rows.length > 1 && <button className="button button-outline" type="button" onClick={() => setRows(rows.filter((item) => item.id !== id))}>Убрать дату</button>}
    </div>)}
    <button className="button button-outline" type="button" disabled={rows.length >= 12} onClick={() => setRows([...rows, { id: browserId(), date: "" }])}>Добавить дату</button>
  </div>;
}

export function CatalogEditor({ catalog, section, agencyChoices }: { catalog: CatalogSettings; section: Section; agencyChoices: { id: string; name: string }[] }) {
  const hotels=catalog.properties ?? defaults;
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [coupons, setCoupons] = useState(() => activeCouponList(catalog));
  const [selected, setSelected] = useState(testCoupon.code);
  const [articles,setArticles]=useState(catalog.articles??[]);
  const [reviews,setReviews] = useState(catalog.reviews ?? []);
  const [excursions,setExcursions] = useState(() => catalogExcursions(catalog));
  const [visas, setVisas] = useState(() => catalogVisas(catalog));
  const [documents, setDocuments] = useState(() => catalogDocuments(catalog));
  const promo = coupons[selected] ?? { ...testCoupon, code: "", active: false };

  function fields(form: FormData) {
    switch (section) {
      case "packages": case "busTrips": case "properties": return {};
      case "articles":return {articles:articles.map(({id})=>({id,title:text(form,id+"-title"),slug:text(form,id+"-slug"),body:text(form,id+"-body"),published:form.has(id+"-published")}))};
      case "reviews": return { reviews:reviews.map(({id}) => ({id, author:text(form,id+"-author"),message:text(form,id+"-message")})) };
      case "pages": return { phone:text(form,"phone"),email:text(form,"email"),officeHours:text(form,"officeHours"),chatDelay:price(form,"chatDelay"), banner: text(form, "banner"), about: text(form, "about"), contacts: text(form, "contacts") };
      case "rates": return { flightMarkup: price(form, "flightMarkup"), hotelPrices: Object.fromEntries(hotels.map(({ slug }) => [slug, price(form, slug)])) };
      case "excursions": return {
        excursionList: excursions.map(({slug}) => {
          const field = (name:string) => text(form,slug+"-"+name);
          return { slug, name:field("title"), program:field("program"), country:field("country"), route:field("route"),
            destinations:field("destinations").split(",").map(city => city.trim()).filter(Boolean), photo:field("photo"),
            language:field("language"),time:field("time"),place:field("place"),price:Number(field("price")),seats:Number(field("seats")),
            dates:[...new Set(form.getAll(slug+"-dates").map(String))].sort() };
        }),
        excursionPrices: Object.fromEntries(excursions.map(({ slug }) => [slug, price(form, `${slug}-price`)])),
        excursionSeats: Object.fromEntries(excursions.map(({ slug }) => [slug, price(form, `${slug}-seats`)])),
        excursionTitles: Object.fromEntries(excursions.map(({ slug }) => [slug, text(form, `${slug}-title`)])),
        excursionDates: Object.fromEntries(excursions.map(({ slug }) => [slug, [...new Set(form.getAll(`${slug}-dates`).map(String))].sort()])),
      };
      case "visas": return { visaOptions: visas.map(({ id }) => ({ id, country: text(form, `${id}-country`), type: text(form, `${id}-type`), price: price(form, id) })) };
      case "translations": return { translationDocuments: documents.map(({ id }) => ({ id, name: text(form, `${id}-name`), unit: text(form, `${id}-unit`) as TranslationDocument["unit"], price: price(form, id) })) };
      case "promotions": return { promo: {
        code: text(form, "code").trim().toUpperCase(), active: text(form,"state")==="active", paused:text(form,"state")==="paused", audience: text(form, "audience") as Coupon["audience"],
        agencyId: text(form, "agencyId"), mode: text(form, "mode") as Coupon["mode"], value: price(form, "value"), minimum: price(form, "minimum"),
        starts: text(form, "starts"), ends: text(form, "ends"), limit: price(form, "limit"), services: form.getAll("services").map(String),
      } };
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const update = fields(new FormData(event.currentTarget));
    setBusy(true); setNotice(""); setError("");
    try {
      await postStage("/api/admin/catalog", { section, ...update });
      if(update.articles)setArticles(update.articles);
      if (update.promo) {
        const coupon = update.promo;
        setCoupons((previous) => ({ ...previous, [coupon.code]: coupon }));
        setSelected(coupon.code);
      }
      setNotice(section==="articles"?"Страницы сохранены. На сайте видны только опубликованные материалы.":"Изменения сохранены и опубликованы.");
    } catch (problem) { setError(problem instanceof Error ? problem.message : "Не удалось сохранить изменения."); }
    finally { setBusy(false); }
  }

  return <form className="panel stage-form" onSubmit={save}>
    <h2>{contentSections[section]}</h2>
    {section === "pages" && <>
      <label>Задержка приветствия помощника, сек. (0 — отключить)<input type="number" min={0} max={300} name="chatDelay" defaultValue={catalog.chatDelay ?? 18} required /></label>
      <label>Баннер на главной<input name="banner" defaultValue={catalog.banner} maxLength={180} /></label>
      <label>О компании<textarea name="about" defaultValue={catalog.about} maxLength={1500} rows={5} required /></label>
      <div className="two-fields"><label>Телефон офиса<input name="phone" type="tel" defaultValue={catalog.phone} maxLength={30} required /></label>
        <label>Почта для клиентов<input type="email" name="email" defaultValue={catalog.email} required maxLength={120} /></label></div>
      <label>Часы работы<input name="officeHours" required defaultValue={catalog.officeHours} maxLength={100} /></label>
      <label>Адрес и контакты<textarea name="contacts" defaultValue={catalog.contacts} maxLength={1000} rows={5} required /></label>
      <div className="order-actions"><a className="text-link" href="/" target="_blank" rel="noopener">Главная ↗</a><a className="text-link" href="/about" target="_blank" rel="noopener">О компании ↗</a><a className="text-link" href="/contacts" target="_blank" rel="noopener">Контакты ↗</a></div>
    </>}
    {section === "rates" && <>
      <label>Сервисный сбор для авиабилетов<select name="flightMarkup" defaultValue={catalog.flightMarkup ?? 15}><option value="10">10%</option><option value="15">15%</option></select></label>
      <div className="two-fields">{hotels.map((hotel) => <label key={hotel.slug}>{hotel.name} · BYN за ночь<input type="number" name={hotel.slug} min={1} max={100000} defaultValue={catalog.hotelPrices?.[hotel.slug] ?? hotel.price} required /></label>)}</div>
    </>}
    {section==="articles"&&<>
      <p>Создайте страницу с собственным адресом. Черновики видны только в редакторе. Опубликованные материалы появятся внизу сайта.</p>
      {articles.map(item=><fieldset key={item.id} className="catalog-item">
        <label>Заголовок<input name={item.id+"-title"} defaultValue={item.title} required minLength={2} maxLength={100}/></label>
        <label>Адрес после /info/ · латиница, цифры и дефис<input name={item.id+"-slug"} defaultValue={item.slug} required pattern="[a-z0-9][a-z0-9\-]{1,59}" placeholder="team"/></label>
        <label>Текст страницы<textarea rows={8} required minLength={5} maxLength={8000} name={item.id+"-body"} defaultValue={item.body}/></label>
        <label className="check-line"><input type="checkbox" name={item.id+"-published"} defaultChecked={item.published}/> Опубликовать при сохранении</label>
        {item.published&&<a href={"/info/"+item.slug} target="_blank" rel="noopener" className="text-link">Открыть страницу</a>}
        <button type="button" className="text-link" onClick={()=>setArticles(articles.filter(a=>a.id!==item.id))}>Убрать страницу</button>
      </fieldset>)}
      <button type="button" className="button button-outline" disabled={articles.length>=40} onClick={()=>setArticles([...articles,{id:browserId(),title:"",body:"",slug:"",published:false}])}>Добавить страницу</button>
    </>}
    {section === "reviews" && <>
      <p>Публикуйте отзывы с разрешения автора. Первые три появятся на главной.</p>
      {reviews.map(item => <fieldset className="catalog-item" key={item.id}>
        <label>Автор<input name={item.id+"-author"} defaultValue={item.author} minLength={2} maxLength={100} required /></label>
        <label>Отзыв<textarea name={item.id+"-message"} defaultValue={item.message} minLength={5} maxLength={700} rows={4} required /></label>
        <button type="button" className="text-link" onClick={()=>setReviews(reviews.filter(row => row.id !== item.id))}>Убрать отзыв</button>
      </fieldset>)}
      <button className="button button-outline" disabled={reviews.length >= 60} type="button" onClick={()=>setReviews([...reviews,{id:browserId(),author:"",message:""}])}>Добавить отзыв</button>
    </>}
    {section === "excursions" && excursions.map((item) => <fieldset className="catalog-item" key={item.slug}>
      <legend>{item.name || "Новая экскурсия"}</legend>
      <div className="two-fields">
        <label>Страна<input name={item.slug+"-country"} defaultValue={item.country} required maxLength={100} /></label>
        <label>Города через запятую<input name={item.slug+"-destinations"} defaultValue={item.destinations.join(", ")} required /></label>
      </div>
      <label>Маршрут<input name={item.slug+"-route"} defaultValue={item.route} maxLength={250} required /></label>
      <label>Программа<textarea name={item.slug+"-program"} defaultValue={item.program} minLength={5} maxLength={1500} rows={4} required /></label>
      <label>Место встречи<input name={item.slug+"-place"} defaultValue={item.place} maxLength={200} required /></label>
      <div className="two-fields">
        <label>Язык<input name={item.slug+"-language"} defaultValue={item.language} maxLength={100} required /></label>
        <label>Начало и длительность<input name={item.slug+"-time"} defaultValue={item.time} maxLength={100} required /></label>
      </div>
      <label>Фото<select name={item.slug+"-photo"} defaultValue={item.photo}>{Object.entries(excursionPhotos).map(([path,label]) => <option key={path} value={path}>{label}</option>)}</select></label>
      <label>Название<input name={`${item.slug}-title`} defaultValue={item.name} maxLength={90} required /></label>
      <div className="two-fields"><label>Цена, BYN<input type="number" name={`${item.slug}-price`} min={1} max={100000} defaultValue={item.price} required /></label>
        <label>Мест на дату<input type="number" name={`${item.slug}-seats`} min={1} max={300} defaultValue={item.seats} required /></label></div>
      <ScheduleFields slug={item.slug} dates={item.dates} />
      <button type="button" className="text-link" onClick={()=>setExcursions(excursions.filter(row => row.slug !== item.slug))}>Убрать из каталога</button>
    </fieldset>)}
    {section === "excursions" && <button className="button button-outline" disabled={excursions.length >= 40} type="button" onClick={() => setExcursions([...excursions,{
      slug:browserId(), name:"",country:"Беларусь",destinations:[],photo:"/images/minsk.webp",program:"",route:"",time:"",language:"Русский",place:"",dates:[""],price:50,seats:10,
    }])}>Добавить экскурсию</button>}
    {section === "visas" && <>
      {visas.map(({ id, country, type, price: amount }) => <fieldset className="catalog-item" key={id}>
        <div className="two-fields"><label>Страна<input name={`${id}-country`} defaultValue={country} required maxLength={100} /></label>
          <label>Вид визы<input name={`${id}-type`} defaultValue={type} required maxLength={100} /></label></div>
        <label>Цена сопровождения, BYN<input name={id} type="number" min={1} max={100000} defaultValue={amount || ""} required /></label>
        {visas.length > 1 && <button className="text-link" type="button" onClick={() => setVisas(visas.filter((item) => item.id !== id))}>Убрать позицию</button>}
      </fieldset>)}
      <button className="button button-outline" type="button" onClick={() => setVisas([...visas, { id: browserId(), country: "", type: "", price: 0 }])}>Добавить страну или вид визы</button>
    </>}
    {section === "translations" && <>
      {documents.map(({ id, name, unit, price: amount }) => <fieldset className="catalog-item" key={id}>
        <div className="two-fields"><label>Документ<input name={`${id}-name`} defaultValue={name} required maxLength={100} /></label>
          <label>Единица расчёта<select name={`${id}-unit`} defaultValue={unit}><option>документ</option><option>страница</option></select></label></div>
        <label>Тариф, BYN<input name={id} type="number" min={1} max={100000} defaultValue={amount || ""} required /></label>
        {documents.length > 1 && <button className="text-link" type="button" onClick={() => setDocuments(documents.filter((item) => item.id !== id))}>Убрать позицию</button>}
      </fieldset>)}
      <button className="button button-outline" type="button" onClick={() => setDocuments([...documents, { id: browserId(), name: "", unit: "документ", price: 0 }])}>Добавить документ</button>
    </>}
    {section === "promotions" && <>
      <label>Выбрать промокод<select value={selected} onChange={(event) => { setSelected(event.target.value); setNotice(""); }}>
        {Object.values(coupons).map((item) => <option value={item.code} key={item.code}>{item.code}{item.paused ? " · пауза" : item.active ? "" : " · отключён"}</option>)}<option value="">Новый промокод</option>
      </select></label>
      <fieldset className="stage-fields catalog-item" key={selected}>
        <div className="two-fields"><label>Код<input name="code" defaultValue={promo.code} maxLength={30} readOnly={Boolean(selected)} required /></label>
          <label>Аудитория<select name="audience" defaultValue={promo.audience}><option value="all">Все</option><option value="public">Туристы</option><option value="agent">Турагенты</option></select></label></div>
        <label>Агентство<select name="agencyId" defaultValue={promo.agencyId}><option value="">Все агентства</option>{agencyChoices.map(({ id, name }) => <option value={id} key={id}>{name}</option>)}</select></label>
        <div className="two-fields"><label>Тип скидки<select name="mode" defaultValue={promo.mode}><option value="percent">Процент</option><option value="fixed">Фиксированная, BYN</option></select></label>
          <label>Размер скидки<input name="value" type="number" min={1} max={100000} defaultValue={promo.value} required /></label>
          <label>Начало<input name="starts" type="date" defaultValue={promo.starts} required /></label><label>Окончание<input name="ends" type="date" defaultValue={promo.ends} required /></label>
          <label>Лимит применений<input name="limit" type="number" min={1} max={10000} defaultValue={promo.limit} required /></label>
          <label>Минимальный заказ, BYN<input name="minimum" type="number" min={0} max={100000} defaultValue={promo.minimum} required /></label></div>
        <fieldset className="file-list"><legend>Услуги · оставьте пустым для всех услуг</legend>{Object.entries(serviceLabels).filter(([id]) => !["feedback", "custom"].includes(id)).map(([id, label]) => <label className="checkbox-row" key={id}><input type="checkbox" name="services" value={id} defaultChecked={promo.services.includes(id)} /><span>{label}</span></label>)}</fieldset>
        <label>Состояние промокода<select name="state" defaultValue={promo.paused ? "paused" : promo.active ? "active" : "off"}>
          <option value="active">Активен</option><option value="paused">Приостановлен</option><option value="off">Отключён</option>
        </select></label>
        <small>При отмене или возврате код остаётся использованным. История и расход лимита сохраняются.</small>
      </fieldset>
    </>}
    {notice && <p role="status" className="notice">{notice}</p>}{error && <p className="form-error" role="alert">{error}</p>}
    <button className="button button-primary" disabled={busy} type="submit">{busy ? "Сохраняем…" : "Сохранить раздел"}</button>
  </form>;
}
