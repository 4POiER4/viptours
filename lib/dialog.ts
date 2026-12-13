import {hotels} from "./hotels";
import {busTours,catalogExcursions,catalogDocuments,catalogVisas,minskDate,type CatalogSettings} from "./stage-data";
import {money,tours} from "./tours";

export const topics=[
  ["Туры","/tours"],["Автобусные туры","/bus-tours"],["Авиабилеты","/flights"],["Отели","/hotels"],
  ["Экскурсии","/excursions"],["Визы","/visas"],["Переводы","/translations"],["Индивидуальный тур","/custom-travel"],
];
export type Answer={text:string;links:{label:string;path:string}[];manager?:boolean};
export function answer(text:string,catalog:CatalogSettings,topic=""):Answer{
  const request=(topic+" "+text).toLowerCase();
  if(/менеджер|оператор|сотрудник|живой человек|\/help/.test(request))return {text:"Вопрос передан сотруднику. Ответ будет в этом чате.",links:[],manager:true};
  const index=[/тур(?!и)/,/автобус/,/авиа|билет|рейс|перел[её]т/,/отел|гостиниц/,/экскурс/,/виз[ыауе]?/,/перевод/,/индивидуал/]
    .reduce((n,re,i)=>re.test(request)?i:n,-1);
  const words=text.toLowerCase().split(/[^а-яёa-z0-9]+/).filter(w=>w.length>=3&&!/^(тур|автобус|отел|гостиниц|экскурс|виз|перевод|хочу|нуж|подбер|найди|покаж|минска)/.test(w));
  const links:{label:string;path:string}[]=[];
  function add(i:number,description:string,label:string,slug=""){
    if((index!==i && !(index===-1&&words.length)) || (words.length&&!words.some(w=>description.toLowerCase().includes(w.length>5?w.slice(0,-1):w))))return;
    links.push({label,path:topics[i][1]+slug});
  }
  for(const t of catalog.packages??tours)if(t.departure>=minskDate()) add(0,t.place+" "+t.name,t.name+" · "+t.departure+" · "+money(t.price),"/"+t.slug+"?adults=1");
  for(const t of catalog.busTrips??busTours)if(t.date>=minskDate()) add(1,t.route+" "+t.country,t.name+" · "+t.date+" · "+money(t.price),"/"+t.slug);
  for(const h of catalog.properties??hotels)add(3,h.country+" "+h.city+" "+h.name,h.name+" · "+money(catalog.hotelPrices?.[h.slug]??h.price)+" за ночь","/"+h.slug);
  for(const e of catalogExcursions(catalog))add(4,e.route+" "+e.name+" "+e.country+" "+e.destinations.join(" "),e.name+" · "+money(e.price),"/"+e.slug);
  for(const v of catalogVisas(catalog))add(5,v.country+" "+v.type,v.country+" · "+v.type+" · "+money(v.price));
  for(const d of catalogDocuments(catalog))add(6,d.name,d.name+" · "+money(d.price)+" за "+d.unit);
  if(links.length)return {text:"По каталогу, предварительно. Даты и итог проверит менеджер.",links:links.slice(0,5)};
  if(index<0)return {text:"Напишите услугу и направление, например «Отели Анталья». Для связи с сотрудником напишите «менеджер».",links:[]};
  const [label,path]=topics[index];
  return {text:index===2?"Укажите маршрут, даты, пассажиров и класс в форме. Покупку оформляет менеджер.":index===7?"В заявке укажите маршрут, даты и бюджет.":"Уточните параметры в форме или напишите «менеджер».",links:[{label,path}]};
}
