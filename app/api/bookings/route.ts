import { createBooking } from "@/lib/reservations";
import { apiJson, jsonReply } from "@/lib/stage-api";
export function POST(request: Request) {
  return apiJson(request, async (input) => {
    const { created, ...booking } = await createBooking(input);
    return jsonReply(booking, created ? 201 : 200);
  });
}
