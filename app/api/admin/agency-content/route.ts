import { z } from "zod";
import { agencyContentSchema } from "@/lib/agency-content";
import { saveAgencyContent } from "@/lib/agency-content-store";
import { apiJson, jsonReply } from "@/lib/stage-api";
import { StageError } from "@/lib/stage-store";
import { requireEditor } from "@/lib/site-auth";

const body = z.object({
  revision: z.union([z.literal(""), z.string().uuid()]),
  content: agencyContentSchema,
});

export function POST(request: Request) {
  return apiJson(request, async (input) => {
    const user = await requireEditor();
    const parsed = body.safeParse(input);
    if (!parsed.success) {
      const problem = parsed.error.issues[0];
      throw new StageError(problem.code === "custom" ? problem.message : "Проверьте обязательные поля и длину текстов.");
    }
    return jsonReply({ revision: await saveAgencyContent(user, parsed.data.content, parsed.data.revision) });
  }, 300000);
}
