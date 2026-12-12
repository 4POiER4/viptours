import { agencyDocument } from "@/lib/agency";
import { jsonReply } from "@/lib/stage-api";
import { StageError } from "@/lib/stage-store";
export async function GET(request: Request, { params }: { params: Promise<{id:string}> }) {
  try { return await agencyDocument((await params).id, Number(new URL(request.url).searchParams.get("file") ?? 0)); }
  catch (error) { return jsonReply({ error: "Документ недоступен." }, error instanceof StageError ? error.status : 500); }
}
