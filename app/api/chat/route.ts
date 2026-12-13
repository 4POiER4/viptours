import {z} from "zod";
import {apiJson,jsonReply} from "@/lib/stage-api";
import {limitAttempt,tokenHash} from "@/lib/site-auth";
import {readCatalog,StageError} from "@/lib/stage-store";
import {incoming,transcript} from "@/lib/messages";
import {answer} from "@/lib/dialog";

const token=z.string().uuid();
const body=z.string().trim().min(1).max(900);
const schema=z.discriminatedUnion("action",[
  z.object({action:z.literal("ask"),body,topic:z.string().max(80).default("")}),
  z.object({action:z.literal("history"),token}),
  z.object({action:z.literal("send"),token,id:token,body,consent:z.literal(true),context:z.string().max(1000).default("")}),
]);
export function POST(request:Request){
  return apiJson(request,async input=>{
    const data=schema.safeParse(input);
    if(!data.success)throw new StageError("Проверьте текст сообщения и согласие.");
    const q=data.data;
    if(q.action==="ask")return jsonReply(answer(q.body,await readCatalog(),q.topic));
    const key=tokenHash(q.token);
    if(q.action==="send"){
      await limitAttempt(request,"chat");
      await incoming("site",key,q.id,(q.context?q.context+"\n":"")+q.body);
    }
    return jsonReply({messages:await transcript("site:"+key)});
  },3500);
}
