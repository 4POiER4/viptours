import { z } from "zod";
import { employee, leadership, config, ApiError, db } from "@/crm/access";
import { campaign, issue, eligible, prep } from "@/crm/campaigns";
import { initial, standard, type Rules } from "@/crm/rules";
import { lost } from "@/crm/products";
import { error, record } from "../route";
import { readBody } from "@/lib/stage-api";
const text = z.string().trim().min(1).max(200);
const name = text.max(60).refine((k) => !Object.hasOwn(Object.prototype, k));
const list = z
  .array(name)
  .max(40)
  .refine((a) => a.length === new Set(a).size);
const input = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("settings"),
    flow: z.object({
      name,
      steps: list,
      fields: list,
      required: z.array(z.object({ stage: name, field: name })).max(100),
      minutes: z.coerce.number().int().min(1).max(43200),
    }),
    sources: list,
    templates: z.array(text.max(2000)).max(60),
    days: z.coerce.number().int().min(0).max(365),
    retention: z.coerce.number().int().min(0).max(36500),
    conflict: z.enum(["client", "ad", "review"]),
  }),
  z.object({ action: z.enum(["plan", "preview"]), data: campaign }),
  z.object({ action: z.literal("stop"), id: z.string().uuid() }),
  z.object({
    action: z.literal("assistant"),
    topic: z.enum([
      "Продажи",
      "Менеджеры",
      "Продукты",
      "Реклама",
      "Диалог",
      "Просрочка",
      "Прогноз",
      "Экспорт",
      "Коррекция",
    ]),
    note: z.string().trim().max(250).default(""),
  }),
  z.object({ action: z.literal("profile"), id: text }),
  z.object({
    action: z.literal("verify"),
    id: text,
    field: z.enum(["email", "phone", "Telegram", "Instagram"]),
    basis: text,
    address: text.optional(),
    version: z.number(),
  }),
  z.object({
    action: z.literal("relation"),
    id: text,
    other: text,
    remove: z.boolean(),
  }),
  z.object({
    action: z.literal("bonus"),
    id: text,
    amount: z.number().int().min(-100000).max(100000),
    basis: text,
    level: text,
    version: z.number(),
  }),
  z.object({ action: z.literal("coupon"), id: text, terms: z.unknown() }),
  z.object({ action: z.literal("disable"), id: text, code: text }),
  z.object({ action: z.literal("export"), id: text }),
]);
const json = (o: object) =>
  Response.json(o, { headers: { "Cache-Control": "no-store" } });
const deny = (): never => {
  throw new ApiError(403, "Недостаточно прав");
};
const fail = (msg: string): never => {
  throw new ApiError(400, msg);
};
const put = (key: string, data: unknown) =>
  prep(
    "INSERT INTO config VALUES(?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data",
    key,
    JSON.stringify(data),
  );
export async function POST(req: Request) {
  try {
    const u = await employee(),
      head = leadership(u),
      marketing = u.role === "Маркетолог";
    if (
      !req.headers.get("content-type")?.startsWith("application/json") ||
      (req.headers.get("origin") &&
        req.headers.get("origin") !== new URL(req.url).origin)
    )
      deny();
    const q = input.parse(
      JSON.parse(await (await readBody(req, 100000)).text()),
    );
    const now = new Date().toISOString();
    const log = (key: string, msg: string) =>
      prep(
        "INSERT INTO audit VALUES(?,?,?,?,?,?,?)",
        crypto.randomUUID(),
        key,
        u.id,
        u.name,
        q.action,
        msg,
        now,
      );
    if (q.action === "assistant") {
      await log("assistant", q.topic + " · " + q.note).run();
      return json({ ok: true });
    }
    if (q.action === "settings") {
      if (!head) deny();
      const f = q.flow;
      const fixed = ["Новая заявка", "Успешно завершена", ...lost];
      if (
        !f.steps.length ||
        f.steps.some((s) => fixed.includes(s)) ||
        (f.name === "Туры" && !f.steps.includes("Бронирование")) ||
        f.fields.some((s) => Object.hasOwn(standard, s))
      )
        fail(
          "Проверьте этапы. Для туров сохраните бронирование. Системные этапы добавляются автоматически.",
        );
      if (
        f.required.some(
          (r) =>
            ![...f.steps, "Новая заявка", "Успешно завершена"].includes(
              r.stage,
            ) ||
            (!f.fields.includes(r.field) && !Object.hasOwn(standard, r.field)),
        )
      )
        fail("Проверьте этапы и обязательные поля");
      if (
        await prep(
          `SELECT 1 FROM records WHERE kind='deal' AND json_extract(data,'$.product')=? AND json_extract(data,'$.status') NOT IN (SELECT value FROM json_each(?)) LIMIT 1`,
          f.name,
          JSON.stringify([...f.steps, ...fixed]),
        ).first()
      )
        fail("Сначала перенесите сделки с удаляемых этапов");
      const rules = await config<Rules>("rules", initial);
      const updated: Rules = {
        flows: [...rules.flows.filter((v) => v.name !== f.name), f],
        templates: q.templates,
        sources: q.sources,
        days: q.days,
        retention: q.retention,
        conflict: q.conflict,
      };
      await db().batch([
        put("rules", updated),
        log("rules", f.name + " · " + f.steps.join(" → ")),
      ]);
      return json({ ok: true });
    }
    if (q.action === "plan" || q.action === "preview" || q.action === "stop") {
      if (!marketing && !head) deny();
      const plans = await config<any[]>("plans", []);
      if (q.action === "stop") {
        await db().batch([
          put(
            "plans",
            plans.map((p) => (p.id === q.id ? { ...p, active: false } : p)),
          ),
          prep(
            "UPDATE crm_letters SET state='Остановлено' WHERE campaign=? AND state='Подготовлено'",
            q.id,
          ),
          log(q.id, "Сценарий остановлен"),
        ]);
      } else {
        if (q.data.coupon && (!head || q.data.segment !== "B2C")) deny();
        if (q.action === "preview") {
          const e = eligible(q.data);
          return json({
            count: await prep("SELECT count(*) n " + e.sql, ...e.args).first(
              "n",
            ),
          });
        }
        if (plans.length >= 100 || plans.some((p) => p.id === q.data.id))
          fail("Проверьте список сценариев");
        await db().batch([
          put("plans", [{ ...q.data, active: true }, ...plans]),
          log(
            q.data.id,
            "Подтверждена локальная подготовка · " + q.data.trigger,
          ),
        ]);
      }
      return json({ ok: true });
    }
    if (marketing || !("id" in q)) return deny();
    const r = await record(q.id, u, "client");
    if (q.action === "profile" || q.action === "export") {
      if (q.action === "export" && !head) deny();
      const relations = (
        await prep(
          "SELECT id,json_extract(data,'$.name') name,json_extract(data,'$.segment') segment FROM records WHERE id IN (SELECT value FROM json_each((SELECT data FROM config WHERE id=?)))" +
            (head ? "" : " AND owner=?"),
          "rel:" + r.id,
          ...(head ? [] : [u.id]),
        ).all()
      ).results;
      const coupons = (
        await prep(
          `SELECT code,data,created,(SELECT count(*) FROM tour_requests WHERE promo=p.code)+(SELECT count(*) FROM stage_reservations WHERE promo=p.code) used FROM crm_coupons p WHERE client=?`,
          r.id,
        ).all<any>()
      ).results.map((c) => ({ ...c, ...JSON.parse(c.data) }));
      const messages = (
        await prep(
          `SELECT m.body,m.state,m.channel,m.created_at FROM channel_messages m JOIN crm_threads t ON t.conversation=m.conversation WHERE t.client=? ${head ? "" : "AND t.owner=?"} ORDER BY created_at DESC LIMIT 500`,
          r.id,
          ...(head ? [] : [u.id]),
        ).all()
      ).results;
      const history = (
        await prep(
          "SELECT channel,state,created FROM crm_letters WHERE client=? ORDER BY created DESC LIMIT 100",
          r.id,
        ).all()
      ).results;
      await log(
        r.id,
        q.action === "profile" ? "Просмотр карточки" : "Выгрузка карточки",
      ).run();
      if (q.action === "export")
        return json({
          profile: r.data,
          related: (
            await prep(
              "SELECT kind,data,created FROM records WHERE client=?",
              r.id,
            ).all<any>()
          ).results.map((v) => ({ ...v, data: JSON.parse(v.data) })),
          coupons,
          messages,
          history,
          relations,
        });
      return json({ coupons, messages, relations, history });
    }
    if (q.action === "verify" || q.action === "bonus") {
      if (r.version !== q.version) throw new ApiError(409, "Обновите карточку");
      const data = r.data;
      if (q.action === "verify") {
        const byAddress = ["Telegram", "Instagram"].includes(q.field);
        if (byAddress ? !q.address : !data[q.field])
          fail("Сначала укажите контакт");
        if (byAddress) {
          if (data.addresses?.[q.field] !== q.address && data.consent)
            delete data.consent[q.field];
          data.addresses = { ...data.addresses, [q.field]: q.address };
        }
        data.verified = {
          ...data.verified,
          [q.field]: { actor: u.name, basis: q.basis, at: now },
        };
      } else {
        if (!head) deny();
        const points = (data.points || 0) + q.amount;
        if (points < 0) fail("Недостаточно баллов");
        data.points = points;
        data.level = q.level;
        data.ledger = [
          { at: now, actor: u.name, change: q.amount, basis: q.basis },
          ...(data.ledger || []),
        ];
      }
      const key = crypto.randomUUID();
      const [saved] = await db().batch([
        prep(
          "UPDATE records SET data=?,version=version+1,token=? WHERE id=? AND version=?",
          JSON.stringify(data),
          key,
          r.id,
          r.version,
        ),
        log(
          r.id,
          (q.action === "verify" ? q.field : "Баллы " + q.amount) +
            " · " +
            q.basis,
        ),
      ]);
      if (!saved.meta.changes) throw new ApiError(409, "Обновите карточку");
      return json({ ok: true });
    }
    if (!head) deny();
    if (q.action === "coupon") {
      if (r.data.segment !== "B2C" || (!r.email && !r.phone))
        fail("Для личного купона нужен контакт частного клиента");
      await db().batch([await issue(r.id, q.terms), log(r.id, "Выдан купон")]);
    }
    if (q.action === "disable")
      await db().batch([
        prep(
          "UPDATE crm_coupons SET data=json_set(data,'$.active',0) WHERE code=? AND client=?",
          q.code,
          r.id,
        ),
        log(r.id, "Купон отключён"),
      ]);
    if (q.action === "relation") {
      const other = await record(q.other, u, "client");
      if ((other.data.segment === "B2C") === (r.data.segment === "B2C"))
        fail("Выберите человека и организацию");
      const actions = [];
      for (const [a, b] of [
        [r.id, other.id],
        [other.id, r.id],
      ]) {
        const key = "rel:" + a,
          ids = (await config<string[]>(key, [])).filter((id) => id !== b);
        if (!q.remove) ids.push(b);
        actions.push(
          ids.length
            ? put(key, ids)
            : prep("DELETE FROM config WHERE id=?", key),
        );
      }
      await db().batch([
        ...actions,
        log(r.id, q.remove ? "Связь снята" : "Связь с организацией"),
      ]);
    }
    return json({ ok: true });
  } catch (e) {
    return error(e);
  }
}
