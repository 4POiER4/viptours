import { StageError } from "./stage-store";

export function jsonReply(data: object, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export function assertOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) throw new StageError("Откройте форму на сайте.", 403);
}

export async function apiJson(request: Request, handler: (input: unknown) => Promise<Response>) {
  try {
    assertOrigin(request);
    if (!request.headers.get("content-type")?.startsWith("application/json")) throw new StageError("Отправьте данные из формы сайта.", 415);
    const body = await request.text();
    if (body.length > 20000) throw new StageError("Заполните форму в пределах допустимого объёма.", 413);
    try { return await handler(JSON.parse(body)); }
    catch (error) { if (error instanceof SyntaxError) throw new StageError("Не удалось прочитать данные формы."); throw error; }
  } catch (error) {
    if (error instanceof StageError) return jsonReply({ error: error.message }, error.status);
    console.error("VIP TOURS stage request failed", error instanceof Error ? error.name : "unknown");
    return jsonReply({ error: "Стенд не сохранил данные. Повторите попытку." }, 500);
  }
}
