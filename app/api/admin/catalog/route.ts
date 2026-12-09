import { z } from "zod";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { getDb } from "@/db";
import { settings } from "@/db/schema";
import { apiJson, jsonReply } from "@/lib/stage-api";
import { audit, readCatalog, requireScope, setSharedFlightMarkup, StageError } from "@/lib/stage-store";
import { isDate } from "@/lib/tours";

const price = z.number().int().min(1).max(100000);
const date = z.string().refine(isDate);
const body = z.object({
  banner: z.string().trim().max(180), about: z.string().trim().min(3).max(1500), contacts: z.string().trim().min(3).max(1000),
  visaPrices: z.record(price), translationPrices: z.record(price), excursionPrices: z.record(price),
  hotelPrices: z.record(price).optional(),
  excursionSeats: z.record(z.number().int().min(1).max(300)), excursionDates: z.record(z.array(date).min(1).max(12)),
  excursionTitles: z.record(z.string().trim().min(3).max(90)),
  flightMarkup: z.union([z.literal(10), z.literal(15)]).optional(),
  promo: z.object({
    code: z.string().trim().regex(/^[A-Z0-9-]{3,30}$/), active: z.boolean(), audience: z.enum(["all","public","agent"]), agencyId: z.string().max(40),
    mode: z.enum(["percent", "fixed"]), value: price, minimum: z.number().int().min(0).max(100000), starts: date, ends: date,
    limit: z.number().int().min(1).max(10000), services: z.array(z.string().max(20)).max(8),
  }),
});

export function POST(request: Request) {
  return apiJson(request, async (input) => {
    const scope = await requireScope();
    const parsed = body.safeParse(input);
    if (!parsed.success) throw new StageError("Проверьте тексты, числа, даты и код акции. Код должен содержать латинские буквы и цифры.");
    const { promo, ...catalog } = parsed.data;
    if (promo.ends < promo.starts || (promo.mode === "percent" && promo.value > 100)) throw new StageError("Проверьте срок действия и размер скидки.");
    const previous = await readCatalog(scope);
    const key = `catalog:${scope}`;
    const value = JSON.stringify({ ...catalog, hotelPrices: catalog.hotelPrices ?? previous.hotelPrices, flightMarkup: catalog.flightMarkup ?? previous.flightMarkup, coupons: { ...previous.coupons, [promo.code]: promo } });
    const updatedAt = new Date().toISOString();
    await getDb().insert(settings).values({ key, scope, value, updatedAt }).onConflictDoUpdate({ target: settings.key, set: { value, updatedAt } });
    const user = await getChatGPTUser();
    if (user && catalog.flightMarkup !== undefined) await setSharedFlightMarkup(catalog.flightMarkup, user.email);
    await audit(scope, "catalog", "Опубликовано обновление контента, цен и промокода");
    return jsonReply({ ok: true });
  });
}
