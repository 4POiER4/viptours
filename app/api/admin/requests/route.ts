import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { getDb } from "@/db";
import { tourRequests } from "@/db/schema";
import { apiJson, jsonReply } from "@/lib/stage-api";
import { requestStatusLabels } from "@/lib/stage-data";
import { audit, StageError, visibleRequests } from "@/lib/stage-store";

const state = z.enum(["received", "in_progress", "closed"]);
const input = z.object({
  reference: z.string().regex(/^VT-[A-F0-9]{12}$/),
  previous: state,
  status: state,
});

export function POST(request: Request) {
  return apiJson(request, async (body) => {
    const user = await getChatGPTUser();
    if (!user) throw new StageError("Войдите в закрытый стенд.", 401);
    const parsed = input.safeParse(body);
    if (!parsed.success) throw new StageError("Проверьте номер и статус заявки.");
    const { reference, previous, status } = parsed.data;
    const changed = await getDb().update(tourRequests).set({ status }).where(and(eq(tourRequests.reference, reference),
      eq(tourRequests.status, previous), visibleRequests(user.userId, user.email))).returning({ reference: tourRequests.reference });
    if (!changed.length) throw new StageError("Статус изменился или заявка недоступна. Обновите список.", 409);
    await audit(user.userId, reference, `${reference} · ${requestStatusLabels[status]}`);
    return jsonReply({ ok: true });
  });
}
