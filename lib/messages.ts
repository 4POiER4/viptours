import {env} from "cloudflare:workers";
import {and,desc,eq,inArray} from "drizzle-orm";
import {getDb} from "@/db";
import {inbox} from "@/db/schema";
import {readCatalog} from "./stage-store";
import {answer} from "./dialog";
import {notify,socialReply,channels} from "./notify";
import {tokenHash} from "./site-auth";

export async function transcript(conversation:string){
  const messages=await getDb().query.inbox.findMany({where:eq(inbox.conversation,conversation),orderBy:desc(inbox.createdAt),limit:50,
    columns:{body:true,state:true,createdAt:true,id:true}});
  return messages.reverse();
}
export async function incoming(channel:string,from:string,externalId:string,body:string,topic=""){
  const db=getDb(),conversation=channel+":"+from;
  const id=tokenHash(conversation+":"+externalId);
  const handed=await db.query.inbox.findFirst({where:and(eq(inbox.conversation,conversation),inArray(inbox.state,["new","taken"]))});
  const host=env.VIPTOURS_PUBLIC_URL;
  const result=handed||channel==="comment"||channel==="site"||!host||!/^https:\/\/[a-z0-9.-]+\/?$/i.test(host)||(channel==="instagram"&&!channels().direct)
    ?undefined:answer(body,await readCatalog(),topic);
  const row={id,channel,conversation,body:body.slice(0,2000),createdAt:new Date().toISOString()};
  const [inserted]=await db.insert(inbox).values({...row,state:!result||result.manager?"new":"auto"}).onConflictDoNothing().returning({id:inbox.id});
  if(!inserted)return;
  if(["telegram","instagram"].includes(channel)&&env.DB){
    const address=channel==="telegram"?"Telegram":"Instagram"
    try{
      await env.DB.prepare(`INSERT OR IGNORE INTO crm_threads(conversation,owner,client)
        SELECT ?,min(r.owner),min(r.id) FROM records r JOIN employees e ON e.id=r.owner
        LEFT JOIN staff_accounts s ON r.owner='staff:'||s.id
        WHERE r.kind='client' AND json_extract(r.data,?)=? AND json_extract(r.data,?) IS NOT NULL
        AND (r.owner='owner' OR (s.active=1 AND s.role IN ('crm_manager','crm_head')))
        HAVING count(*)=1`)
        .bind(conversation,"$.addresses."+address,from,"$.verified."+address).run()
    }catch{console.error("CRM: проверьте назначение диалога")}
  }
  if(!result||result.manager)await notify(id,"Вопрос менеджеру · "+channel+" · откройте раздел «Диалоги»");
  if(result){
    const text=[result.text,...result.links.map(l=>l.label+" "+new URL(l.path,env.VIPTOURS_PUBLIC_URL).href)].join("\n").slice(0,980);
    try{
      await socialReply(channel,from,text);
      await db.insert(inbox).values({...row,id:crypto.randomUUID(),body:text,state:"bot",createdAt:new Date().toISOString()});
    }catch{
      await db.update(inbox).set({state:"new"}).where(eq(inbox.id,id));
      await notify(id,"Не доставлен ответ помощника · "+channel);
    }
  }
}
