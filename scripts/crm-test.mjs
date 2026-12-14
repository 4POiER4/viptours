import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";

const origin = new URL(process.argv[2] ?? "http://127.0.0.1:5187");
assert(["localhost", "127.0.0.1"].includes(origin.hostname), "Use this script only with the local test database.");
assert(process.env.VIPTOURS_DISPOSABLE_DB === "yes", "This test replaces catalog data. Run only on a fresh isolated database with VIPTOURS_DISPOSABLE_DB=yes.");
assert.notEqual(origin.port,"8080")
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

const crm=async(auth=true)=>(await call("/api/crm",{auth})).json();
const work=async(data,auth=true,status=200)=>(await call("/api/crm/work",{data,auth,status})).json();
async function enroll(role){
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
  const accept={action:"accept",token:path.split("#")[1],secret,password,code:otp(0)};
  await call("/api/admin/staff",{auth:false,data:accept});
  await call("/api/admin/staff",{auth:false,data:accept,status:409});
  const login={role:"admin",email,password,code:otp(1)};
  const res=await call("/api/auth/login",{auth:false,data:login});
  const auth=res.headers.getSetCookie()[0].split(";")[0];

 const {user}=await crm(auth);
 return {auth,id:user.id};
}
await call("/api/crm",{auth:false,status:401});
await call("/admin/crm",{auth:false,status:307});
await call("/api/crm/work",{auth:false,status:401});
const manager=await enroll("crm_manager"),other=await enroll("crm_manager"),marketer=await enroll("crm_marketing"),leader=await enroll("crm_head");
await call("/admin/crm",{auth:manager.auth});
await call("/api/admin/catalog",{data:{section:"reviews",reviews:[]},auth:manager.auth,status:403});
await work({action:"note",body:"Личная запись"},manager.auth);
assert.equal((await work(undefined,manager.auth)).note,"Личная запись");
assert.notEqual((await work(undefined,leader.auth)).note,"Личная запись");
const code=randomUUID().slice(0,8);
const base={platform:"YouTube",campaign:"test",product:"",spend:27,views:300,clicks:20,promo:"",creative:"",active:true,start:"",end:""};
for(const [id,m,platform] of [[code,manager,"YouTube"],[code+"b",other,"Threads Ads"],[code+"c",other,"ChatGPT Ads"]]){
 await work({action:"ad",data:{...base,id,platform,manager:m.id}},marketer.auth);
}
const contact=code+"@example.com";
async function lead(ad,name=application.name){
 return create("/api/requests",{...application,contact,name,service:"bus",offer:"grodno",adults:2,children:0,campaign:"QA / test / ad="+ad});
}
const a=await lead(code),b=await lead(code+"b"),c=await lead(code+"c"),un=await lead("unknown"),conflict=await lead(code,"Другое имя");
const get=(state,ref)=>state.records.find(r=>r.data.reference===ref.reference);
const all=await crm();
assert.equal(get(all,a).owner,manager.id);
assert.equal(get(all,b).owner,other.id);
assert.equal(get(all,c).data.source,"ChatGPT Ads");
assert.equal(get(all,b).client,get(all,a).client);
assert.equal(get(all,un).owner,"owner");
assert.equal(get(all,conflict).client,null);
assert.equal(get(await crm(manager.auth),b),undefined);
assert.equal((await crm(marketer.auth)).records.length,0);
assert(!JSON.stringify(await work(undefined,marketer.auth)).includes(contact));
const deal=get(all,a);
const update={action:"stage",id:deal.id,version:deal.version,status:"В работе"};
await call("/api/crm",{data:update,auth:other.auth,status:404});
await call("/api/crm",{data:update,auth:manager.auth});
await call("/api/crm",{data:update,auth:manager.auth,status:409});
await contains(a.statusPath,"В работе",false);
assert.equal((await crm()).records.filter(r=>r.data.reference===a.reference).length,1);
console.log("OK CRM: staff, isolated roles and notes, assignment, three ad sources, review, deduplication, site status");
const visit=await create("/api/requests",{...application,contact,service:"translation",from:"Русский",to:"Английский",items:{passport:1},rush:false,certified:false});
const visa=get(await crm(),visit);
assert.equal(visa.client,get(all,a).client);
assert.equal(visa.data.product,"Переводы");
await call("/api/crm",{data:{action:"stage",id:visa.id,version:visa.version,status:"Оценка"}});
const consent={action:"consent",client:deal.client,channel:"Email",allow:true,basis:"Локальная проверка"};
await work(consent,manager.auth);
const old=(await work(undefined,marketer.auth)).audience.find(v=>v.channel==="Email").total;
await work({...consent,allow:false},manager.auth);
assert.equal((await work(undefined,marketer.auth)).audience.find(v=>v.channel==="Email")?.total??0,old-1);
const item={name:"Импорт тест",email:code+"import@example.com",phone:"",company:"",unp:""};
const batch={action:"import",source:"qa.csv",batch:randomUUID(),rows:[item,item,{...item,email:"x"}],preview:true,offset:0};
await work(batch,manager.auth,403);
assert.deepEqual((await work(batch)).report.map(v=>v.result),["Добавлено","Проверить","Ошибка"]);
await work({...batch,preview:false});
await work({...batch,preview:false});
assert.equal((await crm()).records.filter(r=>r.data.email===item.email).length,1);
await work({action:"undo",batch:batch.batch});
assert.equal((await crm()).records.filter(r=>r.data.email===item.email).length,0);
console.log("OK CRM: consent withdrawal, import preview, retry and undo");
const token=randomUUID();
const thread=(await (await call("/api/chat",{auth:false,data:{action:"send",id:randomUUID(),body:"CRM test "+code,token,consent:true}})).json()).messages[0];
await work({action:"assign",thread:thread.id,owner:manager.id,client:deal.client},leader.auth);
const reply={action:"reply",body:"Ответ CRM",id:thread.id};
await call("/api/admin/messages",{data:reply,auth:other.auth,status:403});
await call("/api/admin/messages",{data:reply,auth:manager.auth});
const history=await (await call("/api/chat",{auth:false,data:{action:"history",token}})).json();
assert.equal(history.messages.at(-1).body,reply.body);
const bookingWeb=await create("/api/bookings",{...booking,kind:"flight",offer:"msq-ist-101",fare:"standard",date:"2027-06-14",returnDate:"2027-06-21",acceptedPrice:940});
await change(bookingWeb.statusPath,"pay",cookie);
assert.equal(get(await crm(),bookingWeb).web.payment,"paid");
await change(bookingWeb.statusPath,"refund");
await change(bookingWeb.statusPath,"refund_confirm",cookie);
assert.equal(get(await crm(),bookingWeb).web.payment,"refunded");
console.log("OK CRM: assigned chat, response, booking payment and refund changes");

const adItem={id:code,spend:30,views:1234,clicks:20};
await work({action:"metrics",items:[adItem]},manager.auth,403);
await work({action:"metrics",items:[adItem]},marketer.auth);
assert.equal((await work(undefined,marketer.auth)).ads.find(a=>a.id===code).views,1234);
const task={title:"Встреча "+code,due:"2027-01-11T12:00",type:"Встреча",repeat:"Каждую неделю",checklist:"[x] Звонок",priority:"Высокий",status:"Открыта"};
const created=await (await call("/api/crm",{auth:manager.auth,data:{action:"create",kind:"task",parent:deal.id,data:task}})).json();
await call("/api/crm",{auth:manager.auth,data:{action:"update",id:created.id,version:created.version,data:{...task,status:"Выполнена"}}});
const next=(await crm(manager.auth)).records.find(r=>r.data.title===task.title&&r.id!==created.id);
assert.equal(next.data.due,"2027-01-18T12:00");
assert.equal(next.data.checklist,"Звонок");
const office=async(data,auth=true,status=200)=>(await call("/api/crm/office",{data,auth,status})).json()
const jobs=async(data,status=200)=>(await call("/api/crm/jobs",{data,status})).json()
const getClient=async()=> (await crm()).records.find(r=>r.id===deal.client)
const profile={action:"profile",id:deal.client}
await office(profile,other.auth,404)
await office(profile,marketer.auth,403)
const card=await getClient()
await office({action:"verify",id:card.id,field:"email",version:card.version,basis:"Личный звонок"},manager.auth)
const bonus={action:"bonus",amount:10,basis:"Проверка",id:card.id,level:"Клуб",version:(await getClient()).version}
await office(bonus,manager.auth,403)
await office(bonus,leader.auth)
assert.equal((await getClient()).data.points,10)
await office({action:"export",id:card.id},manager.auth,403)
assert.equal((await office({action:"export",id:card.id})).profile.email,contact)
const settings={action:"settings",flow:{name:"Сервис"+code,steps:["Рассмотрение"],fields:["Заявитель"],required:[{stage:"Рассмотрение",field:"Заявитель"}],minutes:7},templates:["Добрый день"],sources:["Партнёр"],conflict:"ad",days:5,retention:365}
await office(settings,manager.auth,403)
await office(settings,leader.auth)
const extra=await (await call("/api/crm",{data:{action:"create",kind:"deal",client:card.id,data:{...deal.data,product:settings.flow.name}}})).json()
const move={action:"stage",id:extra.id,status:"Рассмотрение",version:extra.version}
await call("/api/crm",{data:move,status:400})
await call("/api/crm",{data:{action:"update",id:extra.id,version:extra.version,data:{...extra.data,custom:{"Заявитель":"Иван"}}}})
await call("/api/crm",{data:{...move,version:extra.version+1}})
const common={action:"create",kind:"task",data:{...task,title:code,shared:true,type:"Событие"}}
await call("/api/crm",{data:common,auth:manager.auth,status:403})
await call("/api/crm",{data:common})
assert((await crm(marketer.auth)).calendar.some(t=>t.title===code))
console.log("OK custom pipeline, required fields, roles, profile, calendar and points")
const terms={mode:"percent",minimum:0,value:10,ends:"2028-03-01",service:"bus"}
await office({action:"coupon",id:card.id,terms},marketer.auth,403)
await office({action:"coupon",id:card.id,terms})
const promo=(await office(profile)).coupons[0].code
const offer={...application,service:"bus",offer:"grodno",adults:2,children:0,promo,contact}
for(const [address,status] of [["other@example.com",400],[contact,200]]){
 const q=await call("/api/requests/quote",{auth:false,status,data:{...offer,contact:address}})
 if(status===200)assert.equal((await q.json()).discount,39)
}
await create("/api/requests",offer)
await call("/api/requests",{auth:false,data:{...offer,idempotencyKey:randomUUID()},status:409})
assert.equal((await office(profile)).coupons[0].used,1)
console.log("OK contact-bound personal coupon, usage limit, quote and checkout")
const plan={id:randomUUID(),channel:"Email",segment:"B2C",message:"Привет {имя}",when:new Date().toISOString(),trigger:"Акция",interval:7,days:2,coupon:5}
const count=async()=> (await office({action:"preview",data:plan})).count
const before=await count()
await work(consent,manager.auth)
assert.equal(await count(),before+1)
await office({action:"plan",data:plan})
const until=async(fn)=>{for(let i=0;i<60;i++){if(await fn())return;await new Promise(r=>setTimeout(r,1000))}throw Error("timeout")}
const letters=async state=>(await work()).letters.some(l=>l.campaign===plan.id&&l.state===state)
await until(()=>letters("Подготовлено"))
assert.equal((await office(profile)).coupons.length,2)
assert.equal(await count(),0)
await work({...consent,allow:false},manager.auth)
assert(await letters("Отписка"))
await office({action:"stop",id:plan.id})
console.log("OK background scenario, frequency guard and withdrawal")
const job=randomUUID()
const chunk={action:"upload",job,offset:0,total:1,source:"offline.csv",rows:[{name:"Тест",email:contact,phone:"",company:"",unp:"",city:"Минск"}]}
await jobs(chunk)
await jobs({action:"start",job})
const isJob=async state=>(await jobs()).find(v=>v.id===job).state===state
await until(()=>isJob("Готово"))
const info=await (await call("/api/crm/jobs?job="+job)).json()
assert.equal(info.matches[0].id,card.id)
await jobs({action:"review",job,line:1,target:card.id,version:info.matches[0].version})
assert.equal((await getClient()).data.city,"Минск")
assert.equal((await getClient()).data.name,card.data.name)
await jobs({action:"undo",job})
await until(()=>isJob("Отменено"))
assert.equal((await getClient()).data.city,card.data.city)
console.log("OK confirmed enrichment, rollback and original fields")
const crmPost=async(data,auth=true,status=200)=>(await call("/api/crm",{auth,status,data})).json()
const personal=await crmPost({...common,data:{...common.data,shared:false}},marketer.auth)
assert((await crm(marketer.auth)).records.every(v=>v.kind==="task"&&v.owner===marketer.id))
await crmPost({...common,parent:deal.id,data:{...common.data,shared:false}},marketer.auth,403)
await crmPost({action:"delete",id:personal.id,version:personal.version},marketer.auth)
const tag=ad=>({at:new Date().toISOString(),campaign:"test / ad="+ad,click:"gclid=qa",qr:""})
const journey=await create("/api/requests",{...application,contact,service:"translation",from:"Русский",to:"Английский",items:{passport:1},rush:false,certified:false,campaign:"QA / test / ad="+code,touches:JSON.stringify([tag(code+"b"),tag(code)])})
let service=get(await crm(),journey)
assert.deepEqual(service.data.confirmedSources,["Threads Ads","YouTube"])
service=await crmPost({action:"update",id:service.id,version:service.version,data:{...service.data,directCost:3,commission:12}})
const action=(op,data)=>({action:op,id:service.id,version:service.version,data})
service=await crmPost(action("service",{price:100,discount:10,rate:1}))
const income={type:"Поступление",amount:90,basis:"QA",date:"2026-01-05"}
await crmPost(action("settle",{...income,amount:101}),true,400)
service=await crmPost(action("settle",income))
service=await crmPost({...action("stage"),status:"Успешно завершена"})
const totals=async()=> (await work(undefined,marketer.auth)).totals.find(t=>t.ad===code)
assert.equal((await totals()).margin,9)
assert.equal((await totals()).revenue,90)
service=await crmPost(action("settle",{...income,type:"Возврат"}))
assert.equal((await totals()).sales,0)
const option=await crmPost({action:"create",kind:"option",parent:deal.id,data:{country:"ОАЭ",resort:"Дубай",hotel:"QA",category:"4",start:"2027-02-01",end:"2027-02-08",nights:7,meal:"BB",flight:"QA",transfer:"QA",insurance:"QA",supplier:"QA",price:500,currency:"BYN",validUntil:"2027-01-31",rate:1}})
const book=await crmPost({action:"book",id:option.id,version:option.version})
const file=new FormData()
file.set("booking",book.id)
file.set("personal","true")
file.set("file",new Blob(["CRM encrypted QA"]),"qa.txt")
await call("/api/crm/documents",{form:file,auth:manager.auth,status:403})
const saved=await (await call("/api/crm/documents",{form:file})).json()
assert(saved.id.startsWith("enc-"))
await call("/api/crm/documents?id="+saved.id,{auth:manager.auth,status:404})
assert.equal(await (await call("/api/crm/documents?id="+saved.id)).text(),"CRM encrypted QA")
console.log("OK encrypted document, restricted downloads, marketing tasks, attribution, service payments, refund and profit")
await call("/api/admin/staff",{data:{action:"manage",id:manager.id.slice(6),active:false,role:"crm_manager"}});
await call("/api/crm",{auth:manager.auth,status:401});
console.log("OK CRM: metrics import, repeating task, checklist reset, session revocation");
