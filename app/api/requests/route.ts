import { createApplication } from "@/lib/applications";
import { apiJson, jsonReply } from "@/lib/stage-api";

export function POST(request: Request) {
  return apiJson(request, async (input) => {
    const { created, ...data } = await createApplication(input);
    return jsonReply(data, created ? 201 : 200);
  });
}
