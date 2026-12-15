import { env } from "cloudflare:workers";
import { getSiteUser } from "@/lib/site-auth";
import { readCatalog } from "@/lib/stage-store";
import { serviceImageIdPattern, serviceImageIds } from "@/lib/service-catalog";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const absent = () => new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  if (!serviceImageIdPattern.test(id) || !env.BUCKET) return absent();

  const catalog = await readCatalog();
  const published = [catalog.events, catalog.insuranceTypes].some((items) =>
    items?.some((item) => item.published && serviceImageIds(item).includes(id)));
  if (!published) {
    const user = await getSiteUser();
    if (user?.role !== "admin" && user?.role !== "editor") return absent();
  }

  const file = await env.BUCKET.get(`service-images/${id}`);
  const type = file?.httpMetadata?.contentType;
  if (!file || (type !== "image/jpeg" && type !== "image/png" && type !== "image/webp")) return absent();
  return new Response(file.body, { headers: {
    "Content-Type": type,
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  } });
}
