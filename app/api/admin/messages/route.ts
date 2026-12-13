import {and,eq,inArray} from "drizzle-orm";
import {z} from "zod";
import {getDb} from "@/db";
import {inbox} from "@/db/schema";
import {getSiteUser} from "@/lib/site-auth";
import {db as crmDb} from "@/crm/access";
import {audit,StageError} from "@/lib/stage-store";
import {apiJson,jsonReply} from "@/lib/stage-api";
import {deliver,socialReply} from "@/lib/notify";

const schema=z.object({action:z.enum(["take","reply","close","retry"]),id:z.string().min(1).max(150),body:z.string().trim().max(900).default("")});
export function POST(request:Request){
  return apiJson(request,async input=>{
    const user=await getSiteUser();
    if(!user||!["admin","crm_head","crm_manager"].includes(user.role))throw new StageError("Нет доступа к переписке.",user?403:401);
    const parsed=schema.safeParse(input);
    if(!parsed.success)throw new StageError("Проверьте сообщение.");
    const {action,id,body}=parsed.data;
    if(action==="retry"){if(user.role!=="admin")throw new StageError("Нет доступа.",403);await deliver(id);return jsonReply({ok:true});}
    const db=getDb();
    const row=await db.query.inbox.findFirst({where:eq(inbox.id,id)});
    if(!row)throw new StageError("Диалог не найден.",404);
    const {channel,conversation}=row;
    if(user.role==="crm_manager"&&!await crmDb().prepare("SELECT owner FROM crm_threads WHERE conversation=? AND owner=?").bind(conversation,user.userId).first())throw new StageError("Диалог не назначен.",403);
    if(action==="reply"){
      if(!body||channel==="comment")throw new StageError("Проверьте текст или ответьте в приложении.");
      if(channel!=="site"){
        try{await socialReply(channel,conversation.slice(channel.length+1),body);}
        catch{throw new StageError("Ответ не доставлен. Проверьте подключение и разрешения.",502);}
      }
    }
    await db.update(inbox).set({state:action==="close"?"closed":"taken"})
      .where(and(eq(inbox.conversation,conversation),inArray(inbox.state,["new","taken"])));
    if(action==="reply"||action==="close")await db.insert(inbox).values({id:crypto.randomUUID(),conversation,channel,
      body:action==="close"?"Диалог завершён. Если остались вопросы, напишите снова.":body,state:action==="close"?"end":"reply",createdAt:new Date().toISOString()});
    if(action==="reply")await crmDb().prepare("INSERT INTO crm_threads(conversation,owner,first_reply) VALUES (?,?,?) ON CONFLICT(conversation) DO UPDATE SET first_reply=coalesce(first_reply,excluded.first_reply)").bind(conversation,user.role==="admin"?"owner":user.userId,new Date().toISOString()).run();
    await audit(user.userId,id,"Диалог · "+action);
    return jsonReply({ok:true});
  });
}
