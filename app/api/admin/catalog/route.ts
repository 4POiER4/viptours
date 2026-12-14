import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { revisions, settings } from "@/db/schema";
import { catalogEdits, contentSections } from "@/lib/catalog-editor";
import { apiJson, jsonReply } from "@/lib/stage-api";
import { audit, readCatalog, StageError } from "@/lib/stage-store";
import { catalogScope, requireEditor } from "@/lib/site-auth";

export function POST(request: Request) {
  return apiJson(request, async (input) => {
    const user = await requireEditor();
    const scope = catalogScope;
    const parsed = catalogEdits.safeParse(input);
    if(!parsed.success && typeof input==="object" && input && "section" in input && input.section==="articles")
      throw new StageError("У каждой страницы должен быть уникальный адрес. Используйте от 2 до 60 латинских букв в нижнем регистре, цифр или дефисов. Проверьте заголовок и текст.");
    if (!parsed.success) throw new StageError("Проверьте обязательные поля, цены и даты. Проверьте также уникальность адресов карточек и формат маршрута.");
    const { section, ...data } = parsed.data;
    let update: object = data;
    if(parsed.data.section==="properties") update={...data,hotelPrices:Object.fromEntries(parsed.data.properties.map(item=>[item.slug,item.price]))};
    if (parsed.data.section === "promotions") {
      const { promo } = parsed.data;
      if(promo.code.startsWith("VT-P-")) throw new StageError("Префикс VT-P- предназначен для персональных купонов CRM.");
      if (promo.ends < promo.starts || (promo.mode === "percent" && promo.value > 100)) throw new StageError("Проверьте срок действия и размер скидки.");
      if (promo.agencyId && promo.audience === "public") throw new StageError("Для отдельного агентства выберите аудиторию «Турагенты».");
      update = { coupons: { [promo.code]: promo } };
    }
    const key = `catalog:${scope}`;
    const value = JSON.stringify(update);
    const updatedAt = new Date().toISOString();
    const old = await readCatalog();
    const before = Object.fromEntries(Object.keys(update).map(k=>[k,old[k as keyof typeof old]]));
    const db = getDb();
    await db.batch([db.insert(settings).values({ key, scope, value, updatedAt }).onConflictDoUpdate({
      target: settings.key, set: { value: sql`json_patch(${settings.value}, ${value})`, updatedAt },
    }),db.insert(revisions).values({id:crypto.randomUUID(),section:contentSections[section],author:user.email,before:JSON.stringify(before),after:value,createdAt:updatedAt})]);
    await audit(user.userId, "catalog", `Обновлён раздел «${contentSections[section]}»`);
    return jsonReply({ ok: true });
  }, 450000);
}
