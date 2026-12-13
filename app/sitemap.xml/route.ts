import { tours } from "@/lib/tours";
import { busTours, catalogExcursions } from "@/lib/stage-data";
import { readCatalog } from "@/lib/stage-store";

export async function GET() {
  const paths = ["/","/about","/reviews","/contacts","/promotions","/agents","/visas","/translations","/custom-travel",
    "/flights","/hotels","/tours","/bus-tours","/excursions",...tours.map(item=>"/tours/"+item.slug),
    ...busTours.map(item=>"/bus-tours/"+item.slug),...catalogExcursions(await readCatalog()).map(item=>"/excursions/"+item.slug)];
  const entries = paths.map(path => `<url><loc>https://viptours.by${path}</loc></url>`).join("");
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${entries}</urlset>`,{
    headers:{"Content-Type":"application/xml; charset=utf-8"},
  });
}
