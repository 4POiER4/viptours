import { env } from "cloudflare:workers";
import { employee, ApiError, leadership } from "@/crm/access";
import { record, error } from "../route";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  try {
    const u = await employee();
    const id = new URL(req.url).searchParams.get("id");
    if (!id) throw new ApiError(400, "Укажите документ");
    const doc: any = await env
      .DB!.prepare("SELECT * FROM documents WHERE id=?")
      .bind(id)
      .first();
    if (!doc || (doc.personal && !leadership(u)))
      throw new ApiError(404, "Документ не найден");
    await record(doc.booking, u, "booking");
    const file = await env.BUCKET!.get(id);
    if (!file) throw new ApiError(404, "Файл недоступен");
    return new Response(file.body, {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition":
          "attachment; filename*=UTF-8''" + encodeURIComponent(doc.name),
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (e) {
    return error(e);
  }
}
export async function POST(req: Request) {
  try {
    if (
      req.headers.get("origin") &&
      req.headers.get("origin") !== new URL(req.url).origin
    )
      throw new ApiError(403, "Запрос запрещён");
    const u = await employee();
    if (Number(req.headers.get("content-length")) > 11 * 1024 * 1024)
      throw new ApiError(413, "Максимальный размер файла — 10 МБ");
    const f = await req.formData();
    const r = await record(String(f.get("booking")), u, "booking");
    if (f.get("personal") === "true" && !leadership(u))
      throw new ApiError(403, "Доступ к личным документам ограничен");
    const file = f.get("file");
    if (
      !(file instanceof File) ||
      file.size === 0 ||
      file.size > 10 * 1024 * 1024
    )
      throw new ApiError(400, "Выберите файл до 10 МБ");
    const id = crypto.randomUUID();
    await env.BUCKET!.put(id, file.stream());
    try {
      await env.DB!.batch([
        env
          .DB!.prepare(
            "INSERT INTO documents (id,booking,name,type,personal,size,created) VALUES (?,?,?,?,?,?,?)",
          )
          .bind(
            id,
            r.id,
            file.name.slice(0, 200),
            String(f.get("type") || "Другой документ").slice(0, 100),
            f.get("personal") === "true" ? 1 : 0,
            file.size,
            new Date().toISOString(),
          ),
        env
          .DB!.prepare(
            "INSERT INTO audit (id,record,owner,actor,action,details,date) VALUES (?,?,?,?,?,?,?)",
          )
          .bind(
            crypto.randomUUID(),
            r.id,
            r.owner,
            u.name,
            "Документ прикреплён",
            file.name,
            new Date().toISOString(),
          ),
      ]);
    } catch (e) {
      await env.BUCKET!.delete(id);
      throw e;
    }
    return Response.json({ id });
  } catch (e) {
    return error(e);
  }
}
