import {receive} from "@/crm/intake";
import {notify} from "@/lib/notify";
import { createBooking } from "@/lib/reservations";
import { limitAttempt } from "@/lib/site-auth";
import { apiJson, jsonReply } from "@/lib/stage-api";
export function POST(request: Request) {
  return apiJson(request, async (input) => {
    await limitAttempt(request, "public-booking");
    const { created, ...booking } = await createBooking(input);
    if(created) await receive(booking.reference,input);
    if(created) await notify(booking.reference,"Бронь № "+booking.reference+" · проверьте панель VIP TOURS");
    return jsonReply(booking, created ? 201 : 200);
  });
}
