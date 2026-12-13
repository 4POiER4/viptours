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
  const accept={action:"accept",token:path.split("#")[1],secret,password,code:otp(-1)};
  await call("/api/admin/staff",{auth:false,data:accept});
  await call("/api/admin/staff",{auth:false,data:accept,status:409});
  const login={role:"admin",email,password,code:otp(0)};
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
await call("/api/admin/staff",{data:{action:"manage",id:manager.id.slice(6),active:false,role:"crm_manager"}});
await call("/api/crm",{auth:manager.auth,status:401});
console.log("OK CRM: metrics import, repeating task, checklist reset, session revocation");
