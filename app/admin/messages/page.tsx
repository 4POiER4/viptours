import {desc,eq,ne,sql} from "drizzle-orm";
import {getDb} from "@/db";
import {inbox,notifications} from "@/db/schema";
import {requireRole} from "@/lib/site-auth";
import {channels} from "@/lib/notify";
import {transcript} from "@/lib/messages";
import {MessageControls} from "@/components/messages";

export const dynamic="force-dynamic";
export default async function Messages({searchParams}:{searchParams:Promise<{id?:string;page?:string}>}){
  await requireRole("admin","/admin/messages");
  const {id,page}=await searchParams;
  const n=Math.max(1,Math.min(10000,parseInt(page??"1")||1));
  const db=getDb(),config=channels();
  const recent=sql<string>`max(${inbox.createdAt})`;
  const count=sql<number>`sum(case when ${inbox.state}='new' then 1 else 0 end)`;
  const list=await db.select({channel:inbox.channel,id:inbox.id,at:recent,count}).from(inbox).groupBy(inbox.conversation)
    .orderBy(desc(sql`case when ${count}>0 then 1 else 0 end`),desc(recent)).limit(21).offset((n-1)*20);
  const row=await db.query.inbox.findFirst({where:eq(inbox.id,typeof id==="string"?id:list[0]?.id??"")});
  const jobs=await db.query.notifications.findMany({where:ne(notifications.state,"sent"),limit:30});
  const messages=row?await transcript(row.conversation):[];
  return <div className="container inner-page"><a className="back-link" href="/admin">Управление сайтом</a><h1>Диалоги</h1>
    <p className="page-intro">Сайт · включён. Почта · {config.email?"настроена":"выключена"}. Telegram · {config.telegram?"настроен":"выключен"}. Instagram · {config.instagram?"настроен":"выключен"}.</p>
    <div className="service-layout"><section className="panel stage-fields"><h2>Обращения</h2>
      {!list.length&&<p>Здесь появятся вопросы из чата.</p>}
      {list.slice(0,20).map(item=><a className="text-link" key={item.id} href={"/admin/messages?page="+n+"&id="+item.id}>
        {item.channel==="site"?"Сайт":item.channel} · {item.at.slice(0,16).replace("T"," ")} UTC {item.count>0?" · новых "+item.count:""}</a>)}
      {n>1&&<a href={"/admin/messages?page="+(n-1)}>Назад</a>}{list.length>20&&<a href={"/admin/messages?page="+(n+1)}>Далее</a>}
      <a className="button button-outline" href={"/admin/messages?page="+n+(row?"&id="+row.id:"")}>Обновить</a>
    </section>
    {row&&<section className="panel stage-fields"><h2>Переписка</h2>
      {messages.map(m=><div key={m.id}><strong>{m.state==="reply"?"Менеджер":m.state==="bot"?"Помощник":m.state==="end"?"Система":"Посетитель"}</strong> · {m.createdAt.slice(11,16)} UTC
        <p className="dialog-log">{m.body}</p></div>)}
      {messages.at(-1)?.state!=="end"&&<MessageControls id={row.id} comment={row.channel==="comment"}/>}
    </section>}</div>
    {jobs.length>0&&<section className="panel stage-fields"><h2>Уведомления в очереди</h2>{jobs.map(job=><div key={job.id}>{job.message} · {job.channel} · попыток {job.attempts}<MessageControls id={job.id} retry/></div>)}</section>}
  </div>;
}
