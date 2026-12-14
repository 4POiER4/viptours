import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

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

const signIn = async (role, email, password, status = 200) => {
  const response = await call("/api/auth/login", { data: { role, email, password }, auth: false, status });
  const session = response.headers.getSetCookie().map((entry) => entry.split(";")[0]).join("; ");
  if (status === 200) assert(session, "A session cookie is required after successful sign-in");
  return session;
};


cookie=await signIn("admin","admin@viptours.test",process.env.VIPTOURS_TEST_ADMIN_PASSWORD);


const job=randomUUID(),url="/api/crm/jobs"

const send=async(data)=> (await call(url,{data})).json()
const stats=async()=> (await (await call(url+"?job="+job)).json()).totals
const start=Date.now()
for(let offset=0;offset<100000;offset+=500){
 const rows=Array.from({length:500},(_,k)=>{const n=k+offset;return {name:"Тест "+n,phone:"",email:n===99999?"bad":job+"."+(n===99998?0:n)+"@example.com",unp:"",company:""}})
 const chunk={action:"upload",job,source:"100k.csv",total:100000,offset,rows}
 await send(chunk)
 if(!offset)await send(chunk)
 if(offset%20000===0)console.log("staged",offset+500)
}
console.log("uploaded",Date.now()-start)
const until=async(state)=>{
 for(let t=0;t<400;t++){
 const current=(await send()).find(j=>j.id===job)
 if(t%10===0||current.state===state)console.log(current.state,current.done,Date.now()-start)
 assert(!current.state.startsWith("Сбой"))
 if(current.state===state)return
 await new Promise(r=>setTimeout(r,1000))
 }
 throw Error("timeout")
}
await send({action:"start",job})
await send({action:"pause",job})
await until("Приостановлено")
await send({action:"start",job})
await until("Готово")
const counts=await stats()
console.log(counts)
assert.equal(counts.find(r=>r.result==="Добавлено").n,99998)
assert.equal(counts.find(r=>r.result==="Проверить").n,1)
assert.equal(counts.find(r=>r.result==="Ошибка").n,1)
await send({action:"undo",job})
await until("Отменено")
assert.equal((await stats()).find(r=>r.result==="Отменено").n,100000)
console.log("100000 OK")
