import { tours } from "@/lib/tours";
import { busTours, catalogExcursions } from "@/lib/stage-data";
import { readCatalog } from "@/lib/stage-store";

export async function GET() {
  const catalog=await readCatalog();
  const paths = [...(catalog.articles??[]).filter(p=>p.published).map(p=>"/info/"+p.slug),"/","/about","/reviews","/contacts","/promotions","/agents","/visas","/translations","/custom-travel","/insurance","/events",
    "/flights","/hotels","/tours","/bus-tours","/excursions",...(catalog.packages ?? tours).map(item=>"/tours/"+item.slug),
    ...(catalog.busTrips ?? busTours).map(item=>"/bus-tours/"+item.slug),...catalogExcursions(catalog).map(item=>"/excursions/"+item.slug)];
  const entries = paths.map(path => `<url><loc>https://viptours.by${path}</loc></url>`).join("");
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${entries}</urlset>`,{
    headers:{"Content-Type":"application/xml; charset=utf-8"},
  });
}
