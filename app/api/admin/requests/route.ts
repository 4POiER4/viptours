import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { tourRequests } from "@/db/schema";
import { apiJson, jsonReply } from "@/lib/stage-api";
import { requestStatusLabels } from "@/lib/stage-data";
import { audit, StageError } from "@/lib/stage-store";
import { requireAdmin } from "@/lib/site-auth";

const state = z.enum(["received", "in_progress", "closed"]);
const input = z.object({
  reference: z.string().regex(/^VT-[A-F0-9]{12}$/),
  previous: state,
  status: state,
});

export function POST(request: Request) {
  return apiJson(request, async (body) => {
    const user = await requireAdmin();
    const parsed = input.safeParse(body);
    if (!parsed.success) throw new StageError("Проверьте номер и статус заявки.");
    const { reference, previous, status } = parsed.data;
    const changed = await getDb().update(tourRequests).set({ status }).where(and(eq(tourRequests.reference, reference),
      eq(tourRequests.status, previous))).returning({ reference: tourRequests.reference });
    if (!changed.length) throw new StageError("Статус изменился или заявка недоступна. Обновите список.", 409);
    await audit(user.userId, reference, `${reference} · ${requestStatusLabels[status]}`);
    return jsonReply({ ok: true });
  });
}
