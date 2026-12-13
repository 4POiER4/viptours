import {env} from "cloudflare:workers";
import {createHmac,timingSafeEqual} from "node:crypto";
import {z} from "zod";
import {readBody,jsonReply} from "@/lib/stage-api";
import {incoming} from "@/lib/messages";
import {channels} from "@/lib/notify";

type Ctx={params:Promise<{channel:string}>};
function same(received:string|null,secret?:string){
  if(!received||!secret)return false;
  const a=Buffer.from(received),b=Buffer.from(secret);
  return a.length===b.length && timingSafeEqual(a,b);
}
const deny=()=>jsonReply({error:"Канал недоступен"},403);
export async function GET(req:Request,{params}:Ctx){
  const q=new URL(req.url).searchParams;
  if((await params).channel!=="instagram"||!channels().instagram||q.get("hub.mode")!=="subscribe"||!same(q.get("hub.verify_token"),env.VIPTOURS_META_VERIFY))return deny();
  return new Response(q.get("hub.challenge"),{headers:{"Content-Type":"text/plain"}});
}
const insta=z.object({object:z.literal("instagram"),entry:z.array(z.object({
  id:z.string(),
  messaging:z.array(z.object({sender:z.object({id:z.string()}),message:z.object({mid:z.string(),text:z.string().optional(),is_echo:z.boolean().optional()}).optional()})).optional(),
  changes:z.array(z.object({field:z.string(),value:z.unknown()})).optional(),
})).max(100)});
const comment=z.object({id:z.string(),text:z.string(),from:z.object({id:z.string()})});
const telegram=z.object({update_id:z.number(),message:z.object({chat:z.object({id:z.number(),type:z.string()}),text:z.string().optional()}).optional()});
export async function POST(req:Request,{params}:Ctx){
  const {channel}=await params;
  if(channel==="telegram"){
    if(!channels().telegram||!same(req.headers.get("x-telegram-bot-api-secret-token"),env.VIPTOURS_TELEGRAM_SECRET))return deny();
  }else if(channel!=="instagram"||!channels().instagram)return deny();
  const raw=await readBody(req,300000).catch(()=>null);
  if(!raw)return jsonReply({ok:false},413);
  if(channel==="instagram"){
    const sig="sha256="+createHmac("sha256",env.VIPTOURS_META_SECRET!).update(new Uint8Array(await raw.arrayBuffer())).digest("hex");
    if(!same(req.headers.get("x-hub-signature-256"),sig))return deny();
  }
  let payload:unknown;
  try{payload=JSON.parse(await raw.text());}catch{return jsonReply({ok:false},400);}
  if(channel==="telegram"){
    const update=telegram.safeParse(payload).data;
    const message=update?.message;
    if(update&&message?.chat.type==="private"&&message.text)await incoming("telegram",String(message.chat.id),String(update.update_id),message.text);
  }else{
    for(const entry of insta.safeParse(payload).data?.entry??[]){
      if(entry.id!==env.VIPTOURS_META_ACCOUNT)continue;
      for(const {message,sender} of entry.messaging??[])if(message&&!message.is_echo&&sender.id!==entry.id)
        await incoming("instagram",sender.id,message.mid,message.text||"Вложение или ответ на историю. Нужен менеджер.");
      for(const change of entry.changes??[]){
        const v=comment.safeParse(change.value).data;
        if(change.field==="comments"&&v&&v.from.id!==entry.id)await incoming("comment",v.from.id,v.id,v.text+" · "+v.id);
      }
    }
  }
  return jsonReply({ok:true});
}
