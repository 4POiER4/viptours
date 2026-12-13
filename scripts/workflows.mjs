import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";

const origin = new URL(process.argv[2] ?? "http://127.0.0.1:5187");
assert(["localhost", "127.0.0.1"].includes(origin.hostname), "Use this script only with the local test database.");
assert(process.env.VIPTOURS_DISPOSABLE_DB === "yes", "This test replaces catalog data. Run only on a fresh isolated database with VIPTOURS_DISPOSABLE_DB=yes.");
let cookie = "";

async function call(path, { data, form, auth = true, status = 200, method } = {}) {
  const session = typeof auth === "string" ? auth : auth ? cookie : "";
  const headers = { Origin: origin.origin, ...(session ? { Cookie: session } : {}), ...(data ? { "Content-Type": "application/json" } : {}) };
  const response = await fetch(new URL(path, origin), { method: method ?? (data || form ? "POST" : "GET"), headers, body: data ? JSON.stringify(data) : form, redirect: "manual" });
  assert.equal(response.status, status, `${path}: ${response.status === status ? "" : (await response.text()).slice(0, 340)}`);
  return response;
}

const application = { name:"Тестовый турист", contact:"demo@example.com", consent:true };
const booking = { travelers:["Тестовый турист"], contact:"demo@example.com", participants:1, consent:true };
const create = async (path, data, auth = false) => (await call(path, { data:{ ...data, idempotencyKey:randomUUID() }, auth, status:201 })).json();
const change = (path, action, auth = false, status = 200) => call(path.replace("/orders/", "/api/bookings/"), { data: typeof action === "string" ? { action } : action,auth,status });
const contains = async (path, text, auth = true) => assert((await (await call(path, {auth})).text()).includes(text), `${path}: missing ${text}`);
const signIn = async (role, email, password, status = 200) => {
  const response = await call("/api/auth/login", { data: { role, email, password }, auth: false, status });
  const session = response.headers.getSetCookie().map((entry) => entry.split(";")[0]).join("; ");
  if (status === 200) assert(session, "A session cookie is required after successful sign-in");
  return session;
};


cookie=await signIn("admin","admin@viptours.test",process.env.VIPTOURS_TEST_ADMIN_PASSWORD);
const chat=async data=>(await call("/api/chat",{auth:false,data})).json();
const token=randomUUID();
const question={action:"send",id:randomUUID(),token,consent:true,context:"Турция · тест",body:"Когда вылет?"};
await call("/api/chat",{auth:false,data:{...question,consent:false},status:400});
const result=await chat(question);
assert.equal((await chat(question)).messages.length,1);
assert.equal((await chat({action:"history",token:randomUUID()})).messages.length,0);
assert((await chat({action:"ask",body:"отели Анталья"})).links.length);
await contains("/admin/messages","Когда вылет?");
const reply={action:"reply",body:"Вылет в 16 часов",id:result.messages[0].id};
await call("/api/admin/messages",{auth:false,data:reply,status:401});
await call("/api/admin/messages",{data:reply});
assert.equal((await chat({action:"history",token})).messages.at(-1).body,reply.body);
await call("/api/admin/messages",{data:{...reply,action:"close"}});
assert.equal((await chat({action:"history",token})).messages.at(-1).state,"end");
console.log("OK: live chat, delivery, deduplication, consent and private history");

const postEvent=(channel,data,headers)=>fetch(new URL("/api/channels/"+channel,origin),{method:"POST",headers:{"Content-Type":"application/json",...headers},body:JSON.stringify(data)});
const tg={update_id:randomIntForTest(),message:{chat:{id:111,type:"private"},text:"Вопрос из Telegram"}};
function randomIntForTest(){return Math.floor(Math.random()*10000000);}
assert.equal((await postEvent("telegram",tg,{})).status,403);
if(process.env.VIPTOURS_TELEGRAM_SECRET==="qa-test"&&process.env.VIPTOURS_META_SECRET==="qa-only-meta"){
  assert.equal((await postEvent("telegram",tg,{"x-telegram-bot-api-secret-token":"qa-test"})).status,200);
  await contains("/admin/messages","Вопрос из Telegram");
  const insta={object:"instagram",entry:[{id:"123456",messaging:[{sender:{id:"222"},message:{mid:randomUUID(),text:"Вопрос из Instagram"}}]}]};
  assert.equal((await postEvent("instagram",insta,{})).status,403);
  const headers={"x-hub-signature-256":"sha256="+createHmac("sha256","qa-only-meta").update(JSON.stringify(insta)).digest("hex")};
  assert.equal((await postEvent("instagram",insta,headers)).status,200);
  await contains("/admin/messages","Вопрос из Instagram");
  console.log("OK: local Telegram and signed Instagram samples");
}

for(const role of ["editor","analyst"]){
  const email=randomUUID()+"@example.com",password=randomUUID()+"A9";
  const {path}=await (await call("/api/admin/staff",{data:{action:"invite",email,role}})).json();
  const secret=Array.from({length:32},()=>"ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"[Math.floor(Math.random()*32)]).join("");
  const key=Buffer.from(secret.split("").map(s=>"ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(s).toString(2).padStart(5,"0")).join("").match(/.{8}/g).map(s=>parseInt(s,2)));
  function otp(offset){
    const counter=Buffer.alloc(8);
    counter.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)+offset));
    const hash=createHmac("sha1",key).update(counter).digest();
    return String((hash.readUInt32BE(hash.at(-1)&15)&0x7fffffff)%1000000).padStart(6,"0");
  }
  const accept={action:"accept",token:path.split("#")[1],secret,password,code:otp(-1)};
  await call("/api/admin/staff",{auth:false,data:accept});
  await call("/api/admin/staff",{auth:false,data:accept,status:409});
  const login={role:"admin",email,password,code:otp(0)};
  const res=await call("/api/auth/login",{auth:false,data:login});
  const auth=res.headers.getSetCookie()[0].split(";")[0];
  await call("/api/auth/login",{auth:false,data:login,status:401});
  await call(role==="editor"?"/admin/content?section=packages":"/admin/reports",{auth});
  await call("/api/admin/messages",{data:reply,auth,status:403});
  await call("/api/admin/staff",{data:{action:"invite",email,role},auth,status:403});
  await call("/api/admin/catalog",{data:{section:"reviews",reviews:[]},auth,status:role==="editor"?200:403});
}
console.log("OK: two staff roles, single-use enrollment, TOTP and permissions");

const offer={...booking,kind:"flight",offer:"msq-ist-101",fare:"standard",date:"2027-06-14",returnDate:"2027-06-21",acceptedPrice:940};
for(const action of ["cancel","refund"]){
  const promo={code:"QA-"+randomUUID().slice(0,8).toUpperCase(),active:true,audience:"public",agencyId:"",mode:"fixed",value:25,minimum:100,starts:"2000-01-01",ends:"2099-12-31",limit:1,services:["flight"]};
  const data={...offer,promo:promo.code};
  await call("/api/admin/catalog",{data:{section:"promotions",promo:{...promo,paused:true}}});
  await call("/api/bookings/quote",{auth:false,data,status:400});
  await call("/api/admin/catalog",{data:{section:"promotions",promo}});
  const order=await create("/api/bookings",data);
  if(action==="refund"){
    await change(order.statusPath,"pay",cookie);
    await change(order.statusPath,"document_withdraw",cookie);
    await call(order.statusPath+"/document",{auth:false,status:404});
    await change(order.statusPath,"document_issue",cookie);
    await contains(order.statusPath+"/document","Маршрут-квитанция",false);
  }
  await change(order.statusPath,action);
  if(action==="refund")await change(order.statusPath,"refund_confirm",cookie);
  await call("/api/bookings/quote",{auth:false,data,status:409});
}
console.log("OK: withdrawn and reissued document, paused coupon, no reuse after cancellation or refund");
await contains("/admin/history","Промокоды");
for(const section of ["packages","busTrips","properties"])await call("/admin/content?section="+section);
const t={name:"Проверка каталога",country:"Египет",city:"Витебск",place:"Хургада",slug:"qa-egypt",price:1200,childPrice:500,departure:"2027-06-17",nights:7,tag:"Море",image:"/images/side.webp",imageAlt:"Пляж",capacity:3,format:"sea",summary:"Выезд с группой",destinations:["Хургада"],included:["Перелёт"]};
await call("/api/admin/catalog",{data:{section:"packages",packages:[t,t]},status:400});
await call("/api/admin/catalog",{data:{section:"packages",packages:[t]}});
await contains("/tours?country=Египет&city=Витебск&destination=Хургада",t.name,false);
await contains("/tours/qa-egypt",t.name,false);
await contains("/sitemap.xml","qa-egypt",false);
const tour={service:"tour",adults:1,children:0,expectedTotal:1200,expectedDate:t.departure,offer:t.slug};
await call("/api/requests/quote",{data:{...tour,expectedTotal:1300},auth:false,status:409});
await call("/api/requests/quote",{data:{...tour,expectedDate:"2027-06-15"},auth:false,status:409});
await create("/api/requests",{...application,...tour});
console.log("OK: managed inventory, country and city, stale price and date, history, sitemap");

const article={id:randomUUID(),title:"Школа агентств",body:"Проверка отдельной страницы",slug:"qa-team",published:false};
const saveArticle=published=>call("/api/admin/catalog",{data:{section:"articles",articles:[{...article,published}]}});
await saveArticle(false);
await call("/info/qa-team",{auth:false,status:404});
assert(!(await (await call("/",{auth:false})).text()).includes(article.title));
await saveArticle(true);
await contains("/info/qa-team",article.body,false);
await contains("/sitemap.xml","/info/qa-team",false);
await saveArticle(false);
await call("/info/qa-team",{auth:false,status:404});
await contains("/robots.txt","Disallow: /",false);
for(const source of ["countriesru","selectionru","lastru","pereletru","individuallyru","belru","aboutru","contactsru","messageru","politicsru","consentru","visasru","ssylkacontact"]){
  const res=await call("/"+source,{auth:false,status:308});
  const target=new URL(res.headers.get("location"),origin);
  assert.equal(target.origin,origin.origin);
  const page=await call(target.pathname,{auth:false});
  assert.match(page.headers.get("x-robots-tag")??"",/noindex/);
}
console.log("OK: draft and public pages, all 13 redirects, local indexing protection");
