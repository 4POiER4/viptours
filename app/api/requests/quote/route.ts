import { applicationPrice } from "@/lib/applications";
import { apiJson, jsonReply } from "@/lib/stage-api";
import { verifyPromoLimit } from "@/lib/stage-store";

export function POST(request: Request) {
  return apiJson(request, async (input) => {
    const { offer, coupon } = await applicationPrice(input);
    await verifyPromoLimit(coupon);
    return jsonReply({ price: offer.price, discount: coupon.discount, total: coupon.total });
  });
}
