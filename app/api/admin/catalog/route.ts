import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { settings } from "@/db/schema";
import { catalogEdits, contentSections } from "@/lib/catalog-editor";
import { apiJson, jsonReply } from "@/lib/stage-api";
import { audit, StageError } from "@/lib/stage-store";
import { requireAdmin } from "@/lib/site-auth";

export function POST(request: Request) {
  return apiJson(request, async (input) => {
    const { userId: scope } = await requireAdmin();
    const parsed = catalogEdits.safeParse(input);
    if (!parsed.success) throw new StageError("Проверьте обязательные поля, цены и даты. Код акции должен содержать латинские буквы, цифры или дефис.");
    const { section, ...data } = parsed.data;
    let update: object = data;
    if (parsed.data.section === "promotions") {
      const { promo } = parsed.data;
      if (promo.ends < promo.starts || (promo.mode === "percent" && promo.value > 100)) throw new StageError("Проверьте срок действия и размер скидки.");
      if (promo.agencyId && promo.audience === "public") throw new StageError("Для отдельного агентства выберите аудиторию «Турагенты».");
      update = { coupons: { [promo.code]: promo } };
    }
    const key = `catalog:${scope}`;
    const value = JSON.stringify(update);
    const updatedAt = new Date().toISOString();
    await getDb().insert(settings).values({ key, scope, value, updatedAt }).onConflictDoUpdate({
      target: settings.key, set: { value: sql`json_patch(${settings.value}, ${value})`, updatedAt },
    });
    await audit(scope, "catalog", `Обновлён раздел «${contentSections[section]}»`);
    return jsonReply({ ok: true });
  }, 100000);
}
