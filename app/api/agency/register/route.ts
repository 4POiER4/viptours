import { registerAgency } from "@/lib/agency";
import { assertOrigin, jsonReply, readBody } from "@/lib/stage-api";
import { limitAttempt } from "@/lib/site-auth";
import { StageError } from "@/lib/stage-store";

export async function POST(request: Request) {
  try {
    assertOrigin(request);
    const contentType = request.headers.get("content-type");
    if (!contentType?.startsWith("multipart/form-data;")) throw new StageError("Отправьте документы через форму регистрации.");
    await limitAttempt(request, "agency-register");
    const body = await new Response(await readBody(request, 8200000), { headers: { "Content-Type": contentType } }).formData();
    await registerAgency(body);
    return jsonReply({ path: "/agents/login?registered=1" }, 201);
  } catch (error) {
    if (error instanceof StageError) return jsonReply({ error: error.message }, error.status);
    return jsonReply({ error: "Не удалось сохранить регистрационные данные." }, 500);
  }
}
