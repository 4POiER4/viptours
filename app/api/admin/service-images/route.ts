import { env } from "cloudflare:workers";
import { requireEditor } from "@/lib/site-auth";
import { assertOrigin, jsonReply, readBody } from "@/lib/stage-api";
import { StageError } from "@/lib/stage-error";
import { serviceImageLimit } from "@/lib/service-catalog";

export async function POST(request: Request) {
  try {
    assertOrigin(request);
    await requireEditor();
    const bucket = env.BUCKET;
    if (!bucket) throw new StageError("Хранилище фото пока недоступно.", 503);
    const type = request.headers.get("content-type");
    if (type !== "image/jpeg" && type !== "image/png" && type !== "image/webp")
      throw new StageError("Выберите изображение JPG, PNG или WebP.", 415);

    const data = await (await readBody(request, serviceImageLimit)).arrayBuffer();
    const bytes = new Uint8Array(data);
    const starts = (signature: number[], offset = 0) => signature.every((byte, i) => bytes[offset + i] === byte);
    const valid = type === "image/jpeg" ? starts([255, 216, 255])
      : type === "image/png" ? starts([137, 80, 78, 71, 13, 10, 26, 10])
      : starts([82, 73, 70, 70]) && starts([87, 69, 66, 80], 8);
    if (!valid) throw new StageError("Содержимое фото не соответствует формату файла.", 415);

    const imageId = crypto.randomUUID();
    await bucket.put(`service-images/${imageId}`, data, { httpMetadata: { contentType: type } });
    return jsonReply({ imageId }, 201);
  } catch (problem) {
    if (problem instanceof StageError) return jsonReply({ error: problem.message }, problem.status);
    return jsonReply({ error: "Не удалось загрузить фото. Попробуйте ещё раз." }, 500);
  }
}
