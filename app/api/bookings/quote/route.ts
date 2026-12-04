import { bookingQuote } from "@/lib/reservations";
import { apiJson, jsonReply } from "@/lib/stage-api";
import { verifyPromoLimit } from "@/lib/stage-store";
export function POST(request: Request) {
  return apiJson(request, async (input) => {
    const { price, scope, coupon } = await bookingQuote(input);
    await verifyPromoLimit(scope, coupon);
    return jsonReply({ price, discount: coupon.discount, total: coupon.total });
  });
}
