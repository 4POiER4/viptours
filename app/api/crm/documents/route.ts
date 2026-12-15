import { env } from "cloudflare:workers";
import { employee, ApiError, leadership } from "@/crm/access";
import { record, error } from "../route";
import { readBody } from "@/lib/stage-api";
import { StageError } from "@/lib/stage-error";
async function documentKey() {
  if (!env.CRM_FILE_KEY)
    throw new ApiError(503, "Требуется ключ хранилища документов");
  return crypto.subtle.importKey(
    "raw",
    Uint8Array.from(atob(env.CRM_FILE_KEY), (s) => s.charCodeAt(0)),
    "AES-GCM",
    false,
    ["encrypt", "decrypt"],
  );
}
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
    let body: BodyInit = file.body;
    if (id.startsWith("enc-")) {
      const bytes = await file.arrayBuffer();
      body = await crypto.subtle.decrypt(
        {
          name: "AES-GCM",
          iv: bytes.slice(0, 12),
          additionalData: new TextEncoder().encode(id),
        },
        await documentKey(),
        bytes.slice(12),
      );
    }
    await env
      .DB!.prepare("INSERT INTO audit VALUES(?,?,?,?,?,?,?)")
      .bind(
        crypto.randomUUID(),
        doc.booking,
        u.id,
        u.name,
        "Скачивание документа",
        doc.personal ? "Закрытый документ" : doc.type,
        new Date().toISOString(),
      )
      .run();
    return new Response(body, {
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
    const contentType = req.headers.get("content-type");
    if (!contentType?.toLowerCase().startsWith("multipart/form-data;"))
      throw new ApiError(415, "Отправьте документ из формы CRM");
    let f: FormData;
    try {
      const body = await readBody(req, 11 * 1024 * 1024);
      f = await new Response(body, { headers: { "Content-Type": contentType } }).formData();
    } catch (problem) {
      if (problem instanceof StageError && problem.status === 413)
        throw new ApiError(413, "Максимальный размер файла — 10 МБ");
      throw new ApiError(400, "Не удалось прочитать форму документа");
    }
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
    const id = "enc-" + crypto.randomUUID();
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const encrypted = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv, additionalData: new TextEncoder().encode(id) },
      await documentKey(),
      await file.arrayBuffer(),
    );
    const bytes = new Uint8Array(12 + encrypted.byteLength);
    bytes.set(iv);
    bytes.set(new Uint8Array(encrypted), 12);
    await env.BUCKET!.put(id, bytes);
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
            f.get("personal") === "true" ? "Закрытый документ" : file.name,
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
