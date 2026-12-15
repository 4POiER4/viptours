import {receive} from "@/crm/intake";
import {notify} from "@/lib/notify";
import { createApplication } from "@/lib/applications";
import { limitAttempt } from "@/lib/site-auth";
import { apiJson, jsonReply } from "@/lib/stage-api";

export function POST(request: Request) {
  return apiJson(request, async (input) => {
    await limitAttempt(request, "public-request");
    const { created, ...data } = await createApplication(input);
    if(created) await receive(data.reference,input);
    if(created) await notify(data.reference,"Заявка № "+data.reference+" · проверьте панель VIP TOURS");
    return jsonReply(data, created ? 201 : 200);
  });
}
