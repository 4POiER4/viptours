import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { CopySelectionLink } from "@/components/agency-controls";
import { getDb } from "@/db";
import { selections } from "@/db/schema";
import { selectionLink } from "@/lib/agency";
import { readCatalog, validToken } from "@/lib/stage-store";

export const dynamic = "force-dynamic";
export default async function Selection({params}: {params:Promise<{token:string}>}) {
  const { token } = await params;
  if (!validToken(token)) notFound();
  const item = await getDb().query.selections.findFirst({ where:eq(selections.id, token) });
  if (!item) notFound();
  const catalog = await readCatalog();
  return <div className="container inner-page"><a className="back-link" href="/">Главная</a><h1>{item.title}</h1><p className="page-intro">Подборка от вашего турагента. Откройте предложение, чтобы посмотреть условия.</p>
    <section className="panel service-copy"><ul className="quote-lines">{(JSON.parse(item.offers) as string[]).map((id) => {
      const link = selectionLink(id,catalog);
      return !link ? <li key={id}>Предложение снято с публикации</li> : <li key={id}><strong>{link.name}</strong><a className="text-link" href={link.path}>Открыть</a></li>;
    })}</ul><CopySelectionLink /></section></div>;
}
