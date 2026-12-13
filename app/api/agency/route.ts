import { z } from "zod";
import { setCommission, acceptInvitation, inviteMember, manageMember, reviewAgency, saveSelection } from "@/lib/agency";
import { accountEmail, limitAttempt, newPassword } from "@/lib/site-auth";
import { apiJson, jsonReply } from "@/lib/stage-api";
import { StageError } from "@/lib/stage-store";

const body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("commission"), id:z.string().uuid(), percent:z.number().int().min(0).max(100) }),
  z.object({ action: z.literal("review"), id: z.string().uuid(), status: z.enum(["approved", "declined"]) }),
  z.object({ action: z.literal("selection"), id: z.string().uuid(), title: z.string().trim().min(2).max(90), offers: z.array(z.string().max(96)).max(12) }),
  z.object({ action: z.literal("member"), id: z.string().uuid(), email: accountEmail, role: z.enum(["agent", "viewer"]), active: z.boolean() }),
  z.object({ action: z.literal("invite"), id: z.string().uuid(), email: accountEmail, role: z.enum(["agent", "viewer"]) }),
  z.object({ action: z.literal("accept"), token: z.string().regex(/^[a-f0-9]{64}$/), email: accountEmail, password: newPassword }),
]);

export function POST(request: Request) {
  return apiJson(request, async (input) => {
    const parsed = body.safeParse(input);
    if (!parsed.success) throw new StageError("Проверьте данные формы агентства.");
    const data = parsed.data;
    switch (data.action) {
      case "commission": await setCommission(data.id, data.percent); return jsonReply({ok:true});
      case "review": await reviewAgency(data.id, data.status); return jsonReply({ ok: true });
      case "selection": return jsonReply({ path: `/selections/${await saveSelection(data.id, data.title, data.offers)}` }, 201);
      case "member": await manageMember(data.id, data); return jsonReply({ ok: true });
      case "invite": return jsonReply({ path: await inviteMember(data.id, data.email, data.role) }, 201);
      case "accept":
        await limitAttempt(request, "agency-invite", data.email);
        await acceptInvitation(data.token, data.email, data.password);
        return jsonReply({ path: "/agents/login?invited=1" });
    }
  });
}
