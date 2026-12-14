import { z } from "zod";
import {
  ApiError,
  assignee,
  availableEmployees,
  config,
  db,
  employee,
  leadership,
} from "@/crm/access";
import { initial, catalog, type Rules } from "@/crm/rules";
import { channels, phoneKey } from "@/crm/products";
import type { Ad } from "@/crm/intake";
import { error } from "../route";
import { readBody } from "@/lib/stage-api";
import { readCatalog } from "@/lib/stage-store";
import { activeCouponList } from "@/lib/stage-data";

const text = z.string().trim().max(120),
  id = text.min(1);
const contact = z.object({
  name: text,
  phone: text,
  email: text,
  unp: text,
  company: text,
});
const metric = z.coerce.number().finite().min(0).max(1e9);
const ad = z.object({
  id: id.regex(/^[a-zA-Z0-9_-]+$/),
  platform: id,
  campaign: id,
  manager: id,
  product: text,
  promo: text.transform((s) => s.toUpperCase()),
  format: text.optional(),
  copy: z.string().trim().max(2000).optional(),
  audience: text.optional(),
  segment: z.enum(["", "B2B", "B2C"]).optional(),
  budget: metric.optional(),
  reach: metric.optional(),
  plays: metric.optional(),
  completed: metric.optional(),
  spend: metric,
  clicks: metric,
  views: metric,
  creative: z.union([
    z.literal(""),
    z.string().url().max(600).startsWith("https://"),
  ]),
  start: text,
  end: text,
  active: z.boolean(),
});
const input = z.discriminatedUnion("action", [
  z.object({ action: z.literal("note"), body: z.string().trim().max(10000) }),
  z.object({ action: z.literal("ad"), data: ad }),
  z.object({
    action: z.literal("metrics"),
    items: z
      .array(
        z.object({
          id,
          views: metric,
          clicks: metric,
          spend: metric,
          reach: metric.optional(),
          plays: metric.optional(),
          completed: metric.optional(),
        }),
      )
      .min(1)
      .max(500),
  }),
  z.object({
    action: z.literal("assign"),
    thread: id,
    owner: id,
    client: text.optional(),
  }),
  z.object({
    action: z.literal("routing"),
    manager: id,
    products: z.array(id).max(100),
  }),
  z.object({
    action: z.literal("import"),
    source: id,
    batch: z.string().uuid(),
    rows: z.array(contact).min(1).max(100),
    offset: z.number().int().min(0).max(100000),
    preview: z.boolean(),
  }),
  z.object({ action: z.literal("undo"), batch: z.string().uuid() }),
  z.object({
    action: z.literal("consent"),
    client: id,
    channel: id.refine((s) => channels.includes(s)),
    allow: z.boolean(),
    basis: id,
  }),
  z.object({
    action: z.literal("draft"),
    channel: id.refine((s) => channels.includes(s)),
    segment: z.enum(["B2C", "Турагентство", "Компания"]),
    message: z.string().trim().min(3).max(2500),
    when: text,
  }),
]);
const json = (o: object) =>
  Response.json(o, { headers: { "Cache-Control": "private, no-store" } });
const denied = (): never => {
  throw new ApiError(403, "Нужны дополнительные права");
};
const put = (key: string, data: unknown) =>
  db()
    .prepare(
      "INSERT INTO config(id,data) VALUES (?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data",
    )
    .bind(key, JSON.stringify(data));
export async function GET() {
  try {
    const u = await employee(),
      head = leadership(u),
      marketing = u.role === "Маркетолог",
      d = db();
    const note = await config("note:" + u.id, "");
    const messages = marketing
      ? []
      : (
          await d
            .prepare(
              `SELECT m.id,m.body,m.channel,m.state,m.created_at at,t.owner,t.client,t.first_reply firstReply,m.conversation
    FROM channel_messages m LEFT JOIN crm_threads t ON t.conversation=m.conversation ` +
                (head ? "" : " WHERE t.owner=?") +
                " ORDER BY m.created_at DESC LIMIT 300",
            )
            .bind(...(head ? [] : [u.id]))
            .all()
        ).results;
    const batches = head
      ? (
          await d
            .prepare(
              "SELECT batch,source,result,count(*) count,max(created) created FROM crm_imports GROUP BY batch,source,result ORDER BY created DESC LIMIT 50",
            )
            .all()
        ).results
      : [];
    const routing = head ? await config("routing", {}) : {};
    const ads = marketing || head ? await config<Ad[]>("ads", []) : [];
    const totals =
      marketing || head
        ? (
            await d
              .prepare(
                `WITH manual AS (SELECT parent,sum(json_extract(data,'$.price')*json_extract(data,'$.rate')) gross,
 sum((json_extract(data,'$.price')-json_extract(data,'$.supplierCost'))*json_extract(data,'$.rate')) margin
 FROM records WHERE kind='booking' AND json_extract(data,'$.status')='Поездка завершена' GROUP BY parent),
 orders AS (SELECT d.id,d.client,json_extract(d.data,'$.ad') ad,
 CASE WHEN b.reference IS NOT NULL THEN b.payment='paid' AND b.status='confirmed' WHEN json_extract(d.data,'$.serviceAccount') IS NOT NULL THEN json_extract(d.data,'$.serviceAccount.balance')=0 AND json_extract(d.data,'$.status')='Успешно завершена' ELSE m.gross IS NOT NULL END sold,
 coalesce(b.price,m.gross,json_extract(d.data,'$.serviceAccount.gross')) gross, CASE WHEN b.agency_id IS NOT NULL THEN b.price*b.commission/100.0 ELSE 0 END fee,
 coalesce(nullif(json_extract(d.data,'$.commission'),''),m.margin) income,nullif(json_extract(d.data,'$.directCost'),'') cost
 FROM records d LEFT JOIN stage_reservations b ON json_extract(d.data,'$.reference')=b.reference
 LEFT JOIN manual m ON m.parent=d.id WHERE d.kind='deal')
 SELECT ad,count(*) leads,count(DISTINCT client) people,count(DISTINCT CASE WHEN sold THEN client END) buyers,
 sum(CASE WHEN sold THEN 1 ELSE 0 END) sales,
 sum(CASE WHEN sold THEN gross ELSE 0 END) revenue,
 sum(CASE WHEN sold THEN fee ELSE 0 END) fees,
 sum(CASE WHEN sold THEN income ELSE 0 END) income,
 sum(CASE WHEN sold THEN income-fee-cost ELSE 0 END) margin,
 sum(CASE WHEN sold AND (income IS NULL OR cost IS NULL) THEN 1 ELSE 0 END) missing
 FROM orders GROUP BY ad`,
              )
              .all()
          ).results
        : [];
    const coupons =
      marketing || head
        ? Object.values(activeCouponList(await readCatalog())).map((c) => ({
            code: c.code,
            state: c.paused ? "Пауза" : c.active ? "Включён" : "Отключён",
            limit: c.limit,
          }))
        : [];
    const draft = marketing || head ? await config("mailing", null) : null;
    const audience =
      marketing || head
        ? (
            await d
              .prepare(
                `SELECT json_extract(data,'$.segment') segment,j.key channel,count(DISTINCT r.id) total
   FROM records r,json_each(r.data,'$.consent') j WHERE r.kind='client' AND json_extract(j.value,'$.allow')=1
   AND (j.key!='Email' OR r.email IS NOT NULL) GROUP BY segment,channel`,
              )
              .all()
          ).results
        : [];
    return json({
      note,
      messages,
      batches,
      routing,
      ads,
      totals,
      people:
        marketing || head
          ? await d
              .prepare(
                "SELECT count(DISTINCT client) n FROM records WHERE kind='deal' AND json_extract(data,'$.ad')>''",
              )
              .first("n")
          : 0,
      coupons,
      draft,
      audience,
      plans: head || marketing ? await config("plans", []) : [],
      letters:
        head || marketing
          ? (
              await d
                .prepare(
                  "SELECT campaign,state,count(*) n FROM crm_letters GROUP BY campaign,state",
                )
                .all()
            ).results
          : [],
    });
  } catch (e) {
    return error(e);
  }
}
export async function POST(req: Request) {
  try {
    if (
      req.headers.get("origin") &&
      req.headers.get("origin") !== new URL(req.url).origin
    )
      denied();
    if (!req.headers.get("content-type")?.startsWith("application/json"))
      throw new ApiError(415, "Нужен JSON");
    const u = await employee(),
      d = db(),
      head = leadership(u),
      marketing = u.role === "Маркетолог";
    const q = input.parse(
      JSON.parse(await (await readBody(req, 180000)).text()),
    );
    const now = new Date().toISOString();
    const log = (record: string, details: string) =>
      d
        .prepare(
          "INSERT INTO audit(id,record,owner,actor,action,details,date) VALUES (?,?,?,?,?,?,?)",
        )
        .bind(
          crypto.randomUUID(),
          record,
          u.id,
          u.name,
          q.action,
          details,
          now,
        );
    if (q.action === "metrics") {
      if (!head && !marketing) denied();
      const ads = await config<Ad[]>("ads", []);
      const keys = new Set(q.items.map((m) => m.id));
      if (
        keys.size !== q.items.length ||
        q.items.some((m) => !ads.some((a) => a.id === m.id))
      )
        throw new ApiError(
          400,
          "Проверьте ID объявлений. В отчёте есть повторы или неизвестные объявления.",
        );
      const next = ads.map((a) => ({
        ...a,
        ...q.items.find((m) => m.id === a.id),
      }));
      await d.batch([
        put("ads", next),
        log("ads", "Обновлены итоги объявлений · " + keys.size),
      ]);
      return json({ ok: true });
    }
    if (q.action === "note") {
      await put("note:" + u.id, q.body).run();
      return json({ ok: true });
    }
    if (q.action === "ad" || q.action === "draft") {
      if (!head && !marketing) denied();
      if (q.action === "draft") {
        await d.batch([
          put("mailing", q),
          log("mailing", "Черновик · " + q.channel),
        ]);
      } else {
        const data = q.data;
        const dict = catalog(await config<Rules>("rules", initial));
        if (
          !dict.sources.includes(data.platform) ||
          (data.product && !dict.products.includes(data.product))
        )
          throw new ApiError(400, "Проверьте источник и продукт");
        if (data.start && data.end && data.end < data.start)
          throw new ApiError(400, "Проверьте даты");
        const manager = await d
          .prepare(
            "SELECT id FROM (" +
              availableEmployees +
              ") WHERE role='Менеджер' AND id=?",
          )
          .bind(data.manager)
          .first();
        if (!manager)
          throw new ApiError(400, "Укажите действующего менеджера CRM");
        const ads = await config<Ad[]>("ads", []);
        if (
          data.active &&
          data.promo &&
          ads.some(
            (a) => a.id !== data.id && a.active && a.promo === data.promo,
          )
        )
          throw new ApiError(409, "Этот промокод связан с другой рекламой");
        await d.batch([
          put("ads", [data, ...ads.filter((a) => a.id !== data.id)]),
          log(data.id, "Кампания · " + data.campaign),
        ]);
      }
      return json({ ok: true });
    }
    if (q.action === "consent") {
      if (marketing) denied();
      const item = await d
        .prepare(
          "SELECT owner,email,phone FROM records WHERE kind='client' AND id=?",
        )
        .bind(q.client)
        .first();
      if (!item || (!head && item.owner !== u.id)) denied();
      const value = JSON.stringify({
        allow: q.allow,
        basis: q.basis,
        at: now,
        actor: u.id,
      });
      await d.batch([
        d
          .prepare(
            "UPDATE records SET data=json_set(data,?,json(?)),version=version+1 WHERE id=?",
          )
          .bind("$.consent." + q.channel, value, q.client),
        ...(q.allow
          ? []
          : [
              d
                .prepare(
                  "UPDATE crm_letters SET state='Отписка' WHERE client=? AND channel=? AND state='Подготовлено'",
                )
                .bind(q.client, q.channel),
            ]),
        log(q.client, q.channel + " · " + (q.allow ? "Согласие" : "Отписка")),
      ]);
      return json({ ok: true });
    }
    if (!head) denied();
    if (q.action === "assign") {
      await assignee(q.owner);
      const conversation = await d
        .prepare("SELECT conversation FROM channel_messages WHERE id=?")
        .bind(q.thread)
        .first<string>("conversation");
      if (!conversation) throw new ApiError(404, "Диалог не найден");
      if (
        q.client &&
        !(await d
          .prepare(
            "SELECT id FROM records WHERE id=? AND kind='client' AND owner=?",
          )
          .bind(q.client, q.owner)
          .first())
      )
        throw new ApiError(400, "Клиент должен принадлежать этому менеджеру");
      await d.batch([
        d
          .prepare(
            "INSERT INTO crm_threads(conversation,owner,client) VALUES(?,?,?) ON CONFLICT(conversation) DO UPDATE SET owner=excluded.owner,client=excluded.client",
          )
          .bind(conversation, q.owner, q.client || null),
        log(q.thread, "Диалог передан · " + q.owner),
      ]);
    }
    if (q.action === "routing") {
      await assignee(q.manager);
      const dict = catalog(await config<Rules>("rules", initial));
      if (q.products.some((p) => !dict.products.includes(p)))
        throw new ApiError(400, "Проверьте продукт");
      const routes = await config<Record<string, string[]>>("routing", {});
      routes[q.manager] = q.products;
      await d.batch([
        put("routing", routes),
        log(q.manager, "Направления · " + q.products.join(", ")),
      ]);
    }
    if (q.action === "import") {
      const rows = q.rows.map((v, i) => ({
        ...v,
        phone: phoneKey(v.phone),
        email: v.email.toLowerCase(),
        id: q.batch + ":" + (q.offset + i),
      }));
      const seen = new Set<string>(),
        report = [];
      const found = await d.batch(
        rows.map((v) =>
          d
            .prepare(
              "SELECT id FROM records WHERE kind='client' AND (phone=? OR email=? OR unp=?)",
            )
            .bind(v.phone || null, v.email || null, v.unp || null),
        ),
      );
      const writes = [];
      for (const [i, v] of rows.entries()) {
        const match = found[i].results;
        const keys = [v.phone, v.email, v.unp].filter(Boolean);
        const invalid =
          !v.name ||
          !keys.length ||
          (v.phone && !/^[0-9]{9,15}$/.test(v.phone)) ||
          (v.email && !z.string().email().safeParse(v.email).success) ||
          (v.unp && !/^[0-9]{9}$/.test(v.unp));
        const result = invalid
          ? "Ошибка"
          : match.length || keys.some((k) => seen.has(k))
            ? "Проверить"
            : "Добавлено";
        report.push({ name: v.name, result, line: q.offset + i + 1 });
        if (!invalid) keys.forEach((k) => seen.add(k));
        if (q.preview) continue;
        const key = "import:" + v.id;
        if (result === "Добавлено") {
          const data = {
            name: v.name,
            phone: v.phone,
            email: v.email,
            unp: v.unp,
            company: v.company,
            segment:
              v.company || v.unp
                ? /тур|travel/i.test(v.company)
                  ? "Турагентство"
                  : "Компания"
                : "B2C",
            source: q.source,
            channel: v.email ? "Email" : "Телефон",
            communications: [],
            notes: "",
            preferences: "",
          };
          writes.push(
            d
              .prepare(
                "INSERT INTO records(id,kind,owner,phone,email,unp,data,token,created) SELECT ?,'client',?,?,?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM crm_imports WHERE id=?)",
              )
              .bind(
                key,
                u.id,
                v.phone || null,
                v.email || null,
                v.unp || null,
                JSON.stringify(data),
                key,
                now,
                v.id,
              ),
          );
        }
        writes.push(
          d
            .prepare(
              "INSERT OR IGNORE INTO crm_imports(id,batch,source,result,record,payload,created) VALUES(?,?,?,?,?,?,?)",
            )
            .bind(
              v.id,
              q.batch,
              q.source,
              result,
              result === "Добавлено" ? key : null,
              result === "Добавлено" ? "" : JSON.stringify(v),
              now,
            ),
        );
      }
      if (writes.length)
        await d.batch([...writes, log(q.batch, "Импорт · " + q.source)]);
      return json({ report });
    }
    if (q.action === "undo") {
      await d.batch([
        d
          .prepare(
            `DELETE FROM records WHERE id IN (SELECT record FROM crm_imports WHERE batch=?) AND version=1
    AND NOT EXISTS(SELECT 1 FROM records child WHERE child.client=records.id)
    AND NOT EXISTS(SELECT 1 FROM crm_threads WHERE client=records.id)`,
          )
          .bind(q.batch),
        d
          .prepare(
            "UPDATE crm_imports SET result=CASE WHEN record IN (SELECT id FROM records) THEN 'Сохранено после изменений' ELSE 'Отменено' END,payload='' WHERE batch=?",
          )
          .bind(q.batch),
        log(q.batch, "Отмена импорта"),
      ]);
    }
    return json({ ok: true });
  } catch (e) {
    if (e instanceof SyntaxError) return json({ error: "Проверьте JSON" });
    return error(e);
  }
}
