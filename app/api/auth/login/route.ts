import { z } from "zod";
import { accountEmail, safeReturn, signIn } from "@/lib/site-auth";
import { apiJson, jsonReply } from "@/lib/stage-api";
import { StageError } from "@/lib/stage-error";

const credentials = z.object({
  role: z.enum(["admin", "agent"]),
  email: accountEmail,
  password: z.string().min(1).max(200),
  code: z.string().max(8).optional().default(""),
  next: z.string().max(500).optional(),
});

export function POST(request: Request) {
  return apiJson(request, async (input) => {
    const parsed = credentials.safeParse(input);
    if (!parsed.success) throw new StageError("Укажите рабочий email и пароль.");
    const { role, email, password, code, next } = parsed.data;
    const cookie = await signIn(request, role, email, password, code.trim());
    const response = jsonReply({ path: safeReturn(next, role) });
    response.headers.set("Set-Cookie", cookie);
    return response;
  }, 4000);
}
