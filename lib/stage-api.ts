import { StageError } from "./stage-error";

export function jsonReply(data: object, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export function assertOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) throw new StageError("Откройте форму на сайте.", 403);
}

export async function readBody(request: Request, limit: number) {
  if (Number(request.headers.get("content-length")) > limit) throw new StageError("Превышен допустимый размер формы.", 413);
  const reader = request.body?.getReader();
  if (!reader) return new Blob();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let length = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) return new Blob(chunks);
    length += value.byteLength;
    if (length > limit) {
      await reader.cancel();
      throw new StageError("Превышен допустимый размер формы.", 413);
    }
    chunks.push(new Uint8Array(value));
  }
}

export async function apiJson(request: Request, handler: (input: unknown) => Promise<Response>, maxLength = 20000) {
  try {
    assertOrigin(request);
    if (!request.headers.get("content-type")?.startsWith("application/json")) throw new StageError("Отправьте данные из формы сайта.", 415);
    const body = await (await readBody(request, 3 * maxLength)).text();
    if (body.length > maxLength) throw new StageError("Заполните форму в пределах допустимого объёма.", 413);
    try { return await handler(JSON.parse(body)); }
    catch (error) { if (error instanceof SyntaxError) throw new StageError("Не удалось прочитать данные формы."); throw error; }
  } catch (error) {
    if (error instanceof StageError) return jsonReply({ error: error.message }, error.status);
    console.error("VIP TOURS stage request failed", error instanceof Error ? error.name : "unknown");
    return jsonReply({ error: "Стенд не сохранил данные. Повторите попытку." }, 500);
  }
}
