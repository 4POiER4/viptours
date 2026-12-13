import {desc} from "drizzle-orm";
import {getDb} from "@/db";
import {revisions} from "@/db/schema";
import {requireRole} from "@/lib/site-auth";

function changes(prev:unknown,next:unknown,label=""):string[] {
  if(JSON.stringify(prev)===JSON.stringify(next))return [];
  if(next && typeof next==="object"){
    const old=(prev && typeof prev==="object"?prev:{}) as Record<string,unknown>;
    const keys=Array.isArray(next)?new Set([...Object.keys(next),...Object.keys(old)]):Object.keys(next);
    return Array.from(keys).flatMap(k=>changes(old[k],(next as Record<string,unknown>)[k],label?label+" / "+k:k));
  }
  return [label+" · "+(typeof prev==="object"?JSON.stringify(prev):String(prev??"—"))+" → "+String(next??"удалено")];
}
export default async function History({searchParams}:{searchParams:Promise<{page?:string}>}) {
  await requireRole("admin","/admin/history");
  const page=Math.min(100000,Math.max(1,parseInt((await searchParams).page??"1")||1));
  const rows=await getDb().query.revisions.findMany({orderBy:desc(revisions.createdAt),offset:(page-1)*10,limit:11});
  return <div className="container inner-page"><a href="/admin" className="back-link">Управление сайтом</a>
    <h1>История публикаций</h1><section className="panel section-content">
    {!rows.length && <p>Здесь появятся изменения после первой публикации.</p>}
    {rows.slice(0,10).map(row=><details key={row.id} className="record-history">
      <summary>{row.section} · {new Date(row.createdAt).toLocaleString("ru-RU",{timeZone:"Europe/Minsk"})}</summary>
      <p>{row.author}</p>
      <p className="dialog-log">{changes(JSON.parse(row.before),JSON.parse(row.after)).join("\n")||"Сохранено без изменений"}</p>
    </details>)}
    <div className="order-actions">{page>1 && <a className="text-link" href={`?page=${page-1}`}>Назад</a>}{rows.length>10 && <a className="text-link" href={`?page=${page+1}`}>Далее</a>}</div>
    </section></div>;
}
