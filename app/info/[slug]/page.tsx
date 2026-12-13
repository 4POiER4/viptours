import {notFound} from "next/navigation";
import {readCatalog} from "@/lib/stage-store";

type Props={params:Promise<{slug:string}>};
async function article({params}:Props){
  const {slug}=await params;
  return (await readCatalog()).articles?.find(item=>item.slug===slug&&item.published);
}
export async function generateMetadata(props:Props){
  const page=await article(props);
  return {title:page?.title,description:page?.body.slice(0,155)};
}
export default async function InformationPage(props:Props){
  const page=await article(props);
  if(!page)notFound();
  return <article className="container inner-page"><a className="back-link" href="/">Главная</a>
    <h1>{page.title}</h1><section className="panel section-content"><p className="dialog-log">{page.body}</p></section>
  </article>;
}
