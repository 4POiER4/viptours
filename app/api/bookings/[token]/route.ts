import { z } from "zod";
import { changeBooking, setPaymentDue } from "@/lib/reservations";
import { apiJson, jsonReply } from "@/lib/stage-api";
import { StageError } from "@/lib/stage-store";
import { isDate } from "@/lib/tours";
export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return apiJson(request, async (input) => {
    const result = z.object({ action: z.string().max(40), note:z.string().trim().max(500).optional(), newPrice: z.number().int().min(1).max(10000000).optional(), dueAt: z.string().refine((value) => !value || isDate(value)).optional() }).safeParse(input);
    if (!result.success) throw new StageError("Действие не определено.");
    if (result.data.action === "payment_due") await setPaymentDue(token, result.data.dueAt || null);
    else await changeBooking(token, result.data.action, result.data.newPrice,result.data.note);
    return jsonReply({ ok: true });
  });
}
