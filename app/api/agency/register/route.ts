import { registerAgency } from "@/lib/agency";
import { assertOrigin, jsonReply } from "@/lib/stage-api";
import { StageError } from "@/lib/stage-store";

export async function POST(request: Request) {
  try {
    assertOrigin(request);
    if (!request.headers.get("content-type")?.includes("multipart/form-data")) throw new StageError("Отправьте документы через форму регистрации.");
    if (Number(request.headers.get("content-length")) > 2200000) throw new StageError("Размер договора превышает 2 МБ.", 413);
    await registerAgency(await request.formData());
    return jsonReply({ path: "/agents" }, 201);
  } catch (error) {
    if (error instanceof StageError) return jsonReply({ error: error.message }, error.status);
    return jsonReply({ error: "Не удалось сохранить регистрационные данные." }, 500);
  }
}
