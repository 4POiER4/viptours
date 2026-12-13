import {env} from "cloudflare:workers";
import {and,eq,lte,ne,sql} from "drizzle-orm";
import {getDb} from "@/db";
import {notifications} from "@/db/schema";

export function channels(){
  return {
    email:Boolean(env.VIPTOURS_RESEND_KEY && env.VIPTOURS_EMAIL_FROM && env.VIPTOURS_EMAIL_TO),
    manager:Boolean(env.VIPTOURS_TELEGRAM_BOT && env.VIPTOURS_TELEGRAM_MANAGER),
    telegram:Boolean(env.VIPTOURS_TELEGRAM_SECRET && env.VIPTOURS_TELEGRAM_BOT),
    instagram:Boolean(env.VIPTOURS_META_SECRET && env.VIPTOURS_META_VERIFY && env.VIPTOURS_META_ACCOUNT),
    direct:Boolean(env.VIPTOURS_META_ACCESS && /^v[0-9]+[.][0-9]+$/.test(env.VIPTOURS_META_VERSION??"")),
  };
}
async function send(url:string,data:object,headers:Record<string,string>={}){
  const res=await fetch(url,{method:"POST",body:JSON.stringify(data),headers:{"Content-Type":"application/json",...headers},redirect:"error",signal:AbortSignal.timeout(4000)});
  if(!res.ok) throw new Error("Delivery failed");
}
export async function socialReply(channel:string,recipient:string,text:string){
  if(channel==="telegram" && env.VIPTOURS_TELEGRAM_BOT) return send("https://api.telegram.org/bot"+env.VIPTOURS_TELEGRAM_BOT+"/sendMessage",{chat_id:recipient,text});
  if(channel==="instagram" && channels().direct && env.VIPTOURS_META_ACCOUNT)
    return send("https://graph.instagram.com/"+env.VIPTOURS_META_VERSION+"/"+env.VIPTOURS_META_ACCOUNT+"/messages",
      {recipient:{id:recipient},message:{text}},{Authorization:"Bearer "+env.VIPTOURS_META_ACCESS});
  throw new Error("Channel disabled");
}
export async function deliver(id:string){
  const db=getDb();
  const [job]=await db.update(notifications).set({state:"sending",attempts:sql`${notifications.attempts}+1`,nextAt:Date.now()+60000})
    .where(and(eq(notifications.id,id),ne(notifications.state,"sent"),lte(notifications.nextAt,Date.now()))).returning();
  if(!job)return;
  let state="failed";
  try{
    if(job.channel==="email" && channels().email) await send("https://api.resend.com/emails",
      {from:env.VIPTOURS_EMAIL_FROM,to:[env.VIPTOURS_EMAIL_TO],subject:"VIP TOURS · новое обращение",text:job.message},
      {Authorization:"Bearer "+env.VIPTOURS_RESEND_KEY,"Idempotency-Key":job.id});
    else if(job.channel==="manager" && channels().manager) await socialReply("telegram",env.VIPTOURS_TELEGRAM_MANAGER!,job.message);
    else throw new Error("Disabled");
    state="sent";
  }catch{ /* Keep the queue entry. Never log upstream URLs or tokens. */ }
  await db.update(notifications).set({state,nextAt:Date.now()+15000}).where(eq(notifications.id,id));
}
export async function notify(key:string,message:string){
  const config=channels();
  await Promise.all((["email","manager"] as const).filter(c=>config[c]).map(async channel=>{
    try{
      const id=channel+"-"+key;
      await getDb().insert(notifications).values({id,channel,message}).onConflictDoNothing();
      await deliver(id);
    }catch{ console.error("VIP TOURS notification queue unavailable"); }
  }));
}
