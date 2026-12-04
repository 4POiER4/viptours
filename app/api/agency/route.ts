import { z } from "zod";
import { demoAgency, manageMember, reviewAgency, saveSelection } from "@/lib/agency";
import { apiJson, jsonReply } from "@/lib/stage-api";
import { StageError } from "@/lib/stage-store";

const body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("demo") }),
  z.object({ action: z.literal("review"), id: z.string().uuid(), status: z.enum(["approved", "declined"]) }),
  z.object({ action: z.literal("selection"), id: z.string().uuid(), title: z.string().trim().min(2).max(90), offers: z.array(z.string().max(96)).max(12) }),
  z.object({ action: z.literal("member"), id: z.string().uuid(), email: z.string().trim().email().max(100), role: z.enum(["agent", "viewer"]), active: z.boolean() }),
]);

export function POST(request: Request) {
  return apiJson(request, async (input) => {
    const parsed = body.safeParse(input);
    if (!parsed.success) throw new StageError("Проверьте данные формы агентства.");
    const data = parsed.data;
    switch (data.action) {
      case "demo": {
        const id = await demoAgency();
        return jsonReply({ id, path: `/agents?agency=${id}` });
      }
      case "review": await reviewAgency(data.id, data.status); return jsonReply({ ok: true });
      case "selection": return jsonReply({ path: `/selections/${await saveSelection(data.id, data.title, data.offers)}` }, 201);
      case "member": await manageMember(data.id, data); return jsonReply({ ok: true });
    }
  });
}
