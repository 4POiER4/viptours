import { signOut } from "@/lib/site-auth";
import { assertOrigin, jsonReply } from "@/lib/stage-api";
import { StageError } from "@/lib/stage-error";

export async function POST(request: Request) {
  try {
    assertOrigin(request);
    const destination = new URL(request.url).searchParams.get("area") === "admin" ? "/admin/login" : "/agents";
    return new Response(null, { status: 303, headers: { Location: destination, "Set-Cookie": await signOut(), "Cache-Control": "no-store" } });
  } catch (problem) {
    if (problem instanceof StageError) return jsonReply({ error: problem.message }, problem.status);
    return jsonReply({ error: "Не удалось завершить сеанс." }, 500);
  }
}
