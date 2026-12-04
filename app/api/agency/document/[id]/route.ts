import { agencyDocument } from "@/lib/agency";
import { jsonReply } from "@/lib/stage-api";
import { StageError } from "@/lib/stage-store";
export async function GET(_request: Request, { params }: { params: Promise<{id:string}> }) {
  try { return await agencyDocument((await params).id); }
  catch (error) { return jsonReply({ error: "Документ недоступен." }, error instanceof StageError ? error.status : 500); }
}
