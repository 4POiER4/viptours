import { env } from "cloudflare:workers";
import {
  employee,
  assignee,
  availableEmployees,
  ApiError,
  db,
  leadership,
} from "@/crm/access";
import {
  initial,
  steps,
  standard,
  catalog,
  getFlow,
  type Rules,
} from "@/crm/rules";
import { config } from "@/crm/access";
import { lost, phoneKey } from "@/crm/products";
import { syncIntake, webDetails } from "@/crm/intake";
import { STAGES, BOOKING_STATUSES, finance, round, today } from "@/crm/model";

import { fields } from "@/crm/fields";
import { z } from "zod";
export const dynamic = "force-dynamic";
const fail = (s: number, m: string): never => {
  throw new ApiError(s, m);
};
export const unpack = (r: any) =>
  r ? { ...r, data: JSON.parse(r.data) } : null;
export async function record(id: string, user: any, kind?: string) {
  const r = unpack(
    await db().prepare("SELECT * FROM records WHERE id=?").bind(id).first(),
  );
  if (
    !r ||
    (user.role === "Маркетолог" &&
      (r.owner !== user.id || r.kind !== "task" || r.parent || r.client)) ||
    (user.role === "Менеджер" && r.owner !== user.id)
  )
    fail(404, "Запись не найдена или недоступна");
  if (kind && r.kind !== kind) fail(400, "Неверный тип связанной записи");
  return r;
}
const text = z.string().trim().max(4000);
const required = text.min(1, "Заполните обязательные поля");
const num = z.coerce.number().finite().nonnegative().max(1000000000);
const rate = z.coerce.number().positive().max(100000);
const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((v) => {
    const d = new Date(v + "T12:00:00Z");
    return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === v;
  }, "Проверьте дату");
const currency = z.enum(["BYN", "USD", "EUR"]);
const clientSchema = z.object({
  name: required,
  segment: z.enum(["B2C", "Турагентство", "Компания"]).default("B2C"),
  company: text.default(""),
  unp: z
    .string()
    .regex(/^(?:[0-9]{9})?$/)
    .default(""),
  terms: text.default(""),
  city: text.default(""),
  family: text.default(""),
  anniversary: z.union([date, z.literal("")]).optional(),
  visaUntil: z.union([date, z.literal("")]).optional(),
  policyUntil: z.union([date, z.literal("")]).optional(),
  contacts: text.optional(),
  profileCorrection: text.optional(),
  basis: text.optional(),
  birthday: z.union([date, z.literal("")]).default(""),
  phone: text.refine(
    (v) => !v || v.replace(/\D/g, "").length >= 9,
    "Проверьте телефон",
  ),
  email: z.union([z.string().email(), z.literal("")]),
  channel: required,
  source: required,
  preferences: text,
  notes: text,
  communications: z
    .array(z.object({ id: required, date: required, text: required }))
    .max(500)
    .default([]),
});
const dealSchema = z.object({
  product: required.default("Туры"),
  supplier: text.optional(),
  confirmation: text.optional(),
  directCost: z.union([z.literal(""), num]).optional(),
  commission: z.union([z.literal(""), num]).optional(),
  custom: z.record(z.string().max(80), text).optional(),
  destination: required,
  departure: text,
  start: z.union([date, z.literal("")]),
  end: z.union([date, z.literal("")]),
  nights: z.coerce.number().int().min(0).max(365),
  flexibility: text,
  adults: z.coerce.number().int().min(1).max(50),
  children: z.coerce.number().int().min(0).max(30),
  ages: text,
  budget: num,
  currency,
  category: text,
  meal: text,
  flight: text,
  wishes: text,
  source: required,
  nextStep: text,
  nextContact: z.string().refine((v) => !v || Number.isFinite(Date.parse(v))),
  status: required,
  reason: text,
});
const optionSchema = z.object({
  country: required,
  resort: required,
  hotel: required,
  category: required,
  start: date,
  end: date,
  nights: z.coerce.number().int().min(1).max(365),
  meal: required,
  flight: required,
  transfer: required,
  insurance: required,
  supplier: required,
  price: num.positive(),
  currency,
  validUntil: date,
  rate,
});
const taskSchema = z.object({
  shared: z.boolean().default(false),
  type: z.enum(["Задача", "Встреча", "Событие"]).default("Задача"),
  repeat: z
    .enum(["Нет", "Каждый день", "Каждую неделю", "Каждый месяц"])
    .default("Нет"),
  checklist: text.default(""),
  title: required,
  due: required.refine((v) => Number.isFinite(Date.parse(v))),
  priority: z.enum(["Обычный", "Высокий", "Низкий"]),
  status: z.enum(["Открыта", "Выполнена"]),
});
const bookingSchema = optionSchema.extend({
  number: required,
  optionId: required,
  status: z.enum(BOOKING_STATUSES as [string, ...string[]]),
  supplierConfirmation: text,
  supplierCost: num,
  prepayDue: date,
  prepayAmount: num,
  finalDue: date,
  tourists: z
    .array(
      z.object({ name: required, birthDate: z.union([date, z.literal("")]) }),
    )
    .min(1)
    .max(80),
  payments: z.array(z.any()),
  services: text,
  cancelReason: text,
});
const schemas: any = {
  client: clientSchema,
  deal: dealSchema,
  option: optionSchema,
  task: taskSchema,
  booking: bookingSchema,
};
async function checkStage(data: any, status: string) {
  const rules = await config<Rules>("rules", initial);
  if (
    !catalog(rules).products.includes(data.product) ||
    !steps(data.product, await stages(), rules).includes(status)
  )
    fail(400, "Проверьте продукт и этап");
  const flow = getFlow(rules, data.product);
  for (const entry of flow?.required || []) {
    if (entry.stage !== status) continue;
    const key = entry.field;
    const value = Object.hasOwn(standard, key) ? data[key] : data.custom?.[key];
    if (!value)
      fail(
        400,
        "Для этапа «" +
          status +
          "» заполните поле «" +
          (standard[key] || key) +
          "»",
      );
  }
}
function validateDates(data: any) {
  if ("phone" in data && !data.phone && !data.email && !data.unp)
    fail(400, "Укажите телефон, email или УНП");
  if (data.start && data.end && data.end < data.start)
    fail(400, "Дата возвращения должна быть не раньше вылета");
  if (data.currency === "BYN" && data.rate && data.rate !== 1)
    fail(400, "Курс белорусского рубля должен быть равен 1");
  if (data.ages !== undefined) {
    const ages = data.ages
      ? data.ages.split(",").map((v: string) => Number(v.trim()))
      : [];
    if (
      ages.length !== data.children ||
      ages.some((v: number) => !Number.isInteger(v) || v < 0 || v > 17)
    )
      fail(400, "Укажите возраст каждого ребёнка от 0 до 17 через запятую");
  }
}
async function stages() {
  const r: any = await db()
    .prepare("SELECT data FROM config WHERE id='stages'")
    .first();
  return r ? JSON.parse(r.data) : STAGES;
}
function auditStatement(
  u: any,
  id: string,
  owner: string,
  action: string,
  details: string,
  token?: string,
) {
  const values = [
    crypto.randomUUID(),
    id,
    owner,
    u.name,
    action,
    details,
    new Date().toISOString(),
  ];
  return token
    ? db()
        .prepare(
          "INSERT INTO audit (id,record,owner,actor,action,details,date) SELECT ?,?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM records WHERE id=? AND token=?)",
        )
        .bind(...values, id, token)
    : db()
        .prepare(
          "INSERT INTO audit (id,record,owner,actor,action,details,date) VALUES (?,?,?,?,?,?,?)",
        )
        .bind(...values);
}
async function save(
  u: any,
  r: any,
  data: any,
  action: string,
  details: string,
  owner = r.owner,
) {
  const token = crypto.randomUUID();
  const statements: any[] = [
    db()
      .prepare(
        "UPDATE records SET data=?,owner=?,version=version+1,token=?,phone=?,email=?,unp=? WHERE id=? AND version=?",
      )
      .bind(
        JSON.stringify(data),
        owner,
        token,
        r.kind === "client" ? phoneKey(data.phone) || null : null,
        r.kind === "client" && data.email ? data.email.toLowerCase() : null,
        r.kind === "client" ? data.unp || null : null,
        r.id,
        r.version,
      ),
    auditStatement(u, r.id, owner, action, details, token),
  ];
  if (r.kind === "client") {
    for (const channel of [
      "Email",
      "WhatsApp",
      "Viber",
      "Instagram",
      "Telegram",
    ])
      if (!data.consent?.[channel]?.allow)
        statements.push(
          db()
            .prepare(
              "UPDATE crm_letters SET state='Контакт изменён' WHERE client=? AND channel=? AND state='Подготовлено' AND EXISTS(SELECT 1 FROM records WHERE id=? AND token=?)",
            )
            .bind(r.id, channel, r.id, token),
        );
  }
  if (
    r.kind === "deal" &&
    r.data.reference?.startsWith("VT-") &&
    r.data.status !== data.status
  ) {
    const status =
      lost.includes(data.status) || data.status === "Успешно завершена"
        ? "closed"
        : "in_progress";
    const now = new Date().toISOString();
    statements.push(
      db()
        .prepare(
          "UPDATE tour_requests SET status=? WHERE reference=? AND EXISTS(SELECT 1 FROM records WHERE id=? AND token=?)",
        )
        .bind(status, r.data.reference, r.id, token),
      db()
        .prepare(
          "INSERT INTO stage_audit_events(id,scope,entity,event,created_at) SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM records WHERE id=? AND token=?)",
        )
        .bind(
          crypto.randomUUID(),
          u.id,
          r.data.reference,
          status === "closed" ? "Заявка закрыта" : "Заявка в работе",
          now,
          r.id,
          token,
        ),
    );
  }
  if (
    r.kind === "task" &&
    r.data.status !== "Выполнена" &&
    data.status === "Выполнена" &&
    data.repeat &&
    data.repeat !== "Нет"
  ) {
    const due = new Date(data.due.slice(0, 16) + "Z");
    if (data.repeat === "Каждый месяц") {
      const dom = due.getUTCDate();
      due.setUTCDate(1);
      due.setUTCMonth(due.getUTCMonth() + 1);
      due.setUTCDate(
        Math.min(
          dom,
          new Date(
            Date.UTC(due.getUTCFullYear(), due.getUTCMonth() + 1, 0),
          ).getUTCDate(),
        ),
      );
    } else
      due.setUTCDate(
        due.getUTCDate() + (data.repeat === "Каждую неделю" ? 7 : 1),
      );
    const next = {
      ...data,
      status: "Открыта",
      checklist: data.checklist.replace(/^\[x\] /gm, ""),
      due: due.toISOString().slice(0, 16),
    };
    statements.push(
      db()
        .prepare(
          "INSERT INTO records(id,kind,owner,parent,client,data,token,created) SELECT ?,'task',?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM records WHERE id=? AND token=?)",
        )
        .bind(
          crypto.randomUUID(),
          owner,
          r.parent,
          r.client,
          JSON.stringify(next),
          token,
          new Date().toISOString(),
          r.id,
          token,
        ),
    );
  }
  if (
    r.kind === "booking" &&
    data.status === "Поездка завершена" &&
    r.data.status !== "Поездка завершена"
  ) {
    await checkStage(
      (await record(r.parent, u, "deal")).data,
      "Успешно завершена",
    );
    statements.push(
      db()
        .prepare(
          "UPDATE records SET data=json_set(data,'$.status','Успешно завершена'),version=version+1,token=? WHERE id=? AND EXISTS (SELECT 1 FROM records WHERE id=? AND token=?)",
        )
        .bind(token, r.parent, r.id, token),
      auditStatement(
        u,
        r.parent,
        owner,
        "Этап изменён",
        "Поездка завершена → Успешно завершена",
        token,
      ),
    );
  }
  const results = await db().batch(statements);
  if (!results[0].meta.changes)
    fail(409, "Запись уже изменена другим сотрудником. Обновите данные.");
  return record(r.id, u);
}

export async function GET(req: Request) {
  try {
    const u = await employee(),
      all = leadership(u),
      marketing = u.role === "Маркетолог";
    if (!marketing) await syncIntake();
    const where = all ? "" : marketing ? " WHERE 0" : " WHERE owner=?";
    const args = all || marketing ? [] : [u.id];
    const params = new URL(req.url).searchParams;
    const search = (params.get("q") || "").trim().toLowerCase().slice(0, 120);
    const page = Math.min(
      10000,
      Math.max(0, parseInt(params.get("page") || "0") || 0),
    );
    const rules = await config<Rules>("rules", initial);
    const searchWhere = search
      ? " AND (instr(json_extract(data,'$.lookup'),?) OR instr(lower(data),?) OR instr(data,?) OR instr(phone,?))"
      : "";
    const terms = search
      ? [
          search,
          search,
          search[0].toUpperCase() + search.slice(1),
          phoneKey(search) || "x",
        ]
      : [];
    const clientWhere =
      " WHERE kind='client' " +
      (all ? "" : marketing ? " AND 0" : " AND owner=?") +
      searchWhere;
    const rows = marketing
      ? await db()
          .prepare(
            "SELECT * FROM records WHERE kind='task' AND owner=? AND parent IS NULL AND client IS NULL ORDER BY created DESC LIMIT 3000",
          )
          .bind(u.id)
          .all()
      : await db()
          .prepare(
            "SELECT * FROM records" +
              (where ? where + " AND " : " WHERE ") +
              "kind!='client' ORDER BY created DESC LIMIT 3000",
          )
          .bind(...args)
          .all();
    const clients = await db()
      .prepare(
        "SELECT * FROM records" +
          clientWhere +
          " ORDER BY created DESC,id LIMIT 200 OFFSET ?",
      )
      .bind(...args, ...terms, page * 200)
      .all();
    const count = await db()
      .prepare("SELECT count(*) n FROM records" + clientWhere)
      .bind(...args, ...terms)
      .first("n");
    const ids = new Set(rows.results.map((r) => r.client).filter(Boolean));
    for (const c of clients.results) ids.delete(c.id);
    const related = ids.size
      ? await db()
          .prepare(
            "SELECT * FROM records WHERE kind='client' AND id IN (SELECT value FROM json_each(?))" +
              (all ? "" : " AND owner=?"),
          )
          .bind(JSON.stringify([...ids]), ...args)
          .all()
      : null;
    const calendar = await db()
      .prepare(
        "SELECT id,owner,json_extract(data,'$.title') title,json_extract(data,'$.due') due,json_extract(data,'$.type') type FROM records WHERE kind='task' AND json_extract(data,'$.shared')=1 AND json_extract(data,'$.status')='Открыта' ORDER BY due LIMIT 500",
      )
      .all();
    const dates = marketing
      ? []
      : (
          await db()
            .prepare(
              "SELECT id,owner,kind,json_extract(data,'$.name') name,json_extract(data,'$.birthday') birthday,json_extract(data,'$.anniversary') anniversary,json_extract(data,'$.visaUntil') visaUntil,json_extract(data,'$.policyUntil') policyUntil FROM records WHERE kind='client' AND (json_extract(data,'$.birthday')>'' OR json_extract(data,'$.anniversary')>'' OR json_extract(data,'$.visaUntil')>'' OR json_extract(data,'$.policyUntil')>'')" +
                (all ? "" : " AND owner=?"),
            )
            .bind(...args)
            .all()
        ).results;
    const waiting = marketing
      ? []
      : (
          await db()
            .prepare(
              "SELECT m.conversation,min(m.created_at) at FROM channel_messages m LEFT JOIN crm_threads t ON m.conversation=t.conversation WHERE m.state IN ('new','taken') AND NOT EXISTS(SELECT 1 FROM channel_messages r WHERE r.conversation=m.conversation AND r.created_at>=m.created_at AND r.state IN ('reply','end'))" +
                (all ? "" : " AND t.owner=?") +
                " GROUP BY m.conversation LIMIT 500",
            )
            .bind(...args)
            .all()
        ).results;
    const logs = await db()
      .prepare(
        "SELECT * FROM audit" +
          (all || marketing
            ? where
            : " WHERE owner=? AND EXISTS(SELECT 1 FROM records r WHERE r.id=audit.record AND r.owner=audit.owner)") +
          " ORDER BY date DESC LIMIT 500",
      )
      .bind(...args)
      .all();
    const docs = await db()
      .prepare(
        "SELECT documents.* FROM documents JOIN records ON records.id=documents.booking" +
          (all
            ? ""
            : marketing
              ? " WHERE 0"
              : " WHERE records.owner=? AND documents.personal=0"),
      )
      .bind(...args)
      .all();
    const users = await db()
      .prepare("SELECT id,name,role,active FROM (" + availableEmployees + ")")
      .all();
    const records = [
      ...rows.results,
      ...clients.results,
      ...(related?.results || []),
    ].map(unpack);
    await webDetails(records);
    return Response.json(
      {
        user: u,
        waiting,
        rules,
        catalog: catalog(rules),
        calendar: calendar.results,
        dates,
        clientIds: clients.results.map((c) => c.id),
        page,
        count,
        records,
        users: users.results,
        audit: logs.results,
        documents: docs.results,
        stages: await stages(),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    return error(e);
  }
}
export function error(e: any) {
  if (e instanceof ApiError)
    return Response.json({ error: e.message }, { status: e.status });
  if (e instanceof z.ZodError)
    return Response.json(
      {
        error:
          "Проверьте поля: " + e.issues.map((i) => i.path.join(".")).join(", "),
      },
      { status: 400 },
    );
  if (String(e).includes("UNIQUE"))
    return Response.json(
      {
        error:
          "Такая запись уже существует. Проверьте телефон, email или повторное бронирование.",
      },
      { status: 409 },
    );
  console.error(e);
  return Response.json(
    {
      error:
        "Не удалось выполнить операцию. Повторите попытку; введённые данные сохранены в форме.",
    },
    { status: 503 },
  );
}
export async function POST(req: Request) {
  try {
    const origin = req.headers.get("origin");
    if (origin && origin !== new URL(req.url).origin)
      fail(403, "Запрос с другого сайта запрещён");
    if (Number(req.headers.get("content-length")) > 200000)
      fail(413, "Слишком большой запрос");
    const u = await employee();
    const b: any = await req.json();
    if (!b || typeof b.action !== "string") fail(400, "Не указано действие");
    const d = db();
    if (
      u.role === "Маркетолог" &&
      !(
        (b.action === "create" &&
          b.kind === "task" &&
          !b.parent &&
          !b.client) ||
        ["update", "delete"].includes(b.action)
      )
    )
      fail(403, "Продажи доступны отделу продаж");
    if (b.action === "stages") {
      if (u.role === "Менеджер") fail(403, "Недостаточно прав");
      const values = z.array(required.max(60)).min(3).max(15).parse(b.data);
      if (
        new Set(values).size !== values.length ||
        !values.includes("Новая заявка") ||
        !values.includes("Бронирование") ||
        !values.includes("Успешно завершена") ||
        values.includes("Отказ")
      )
        fail(
          400,
          "Сохраните системные этапы: Новая заявка, Бронирование, Успешно завершена; названия должны быть уникальными",
        );
      const original = await stages();
      const awaitedStage = (s: string) => original.includes(s);
      const r = await d
        .prepare("SELECT data FROM records WHERE kind='deal'")
        .all();
      if (
        r.results.some((x: any) => {
          const s = JSON.parse(x.data).status;
          return awaitedStage(s) && !values.includes(s);
        })
      )
        fail(400, "Нельзя удалить этап, на котором есть заявки");
      await d.batch([
        d
          .prepare(
            "INSERT INTO config (id,data) VALUES ('stages',?) ON CONFLICT(id) DO UPDATE SET data=excluded.data",
          )
          .bind(JSON.stringify(values)),
        auditStatement(
          u,
          "stages",
          u.id,
          "Воронка изменена",
          values.join(" → "),
        ),
      ]);
      return Response.json({ ok: true });
    }
    if (b.action === "create") {
      const kind = z.enum(["client", "deal", "option", "task"]).parse(b.kind);
      const data = schemas[kind].parse(b.data);
      if (kind === "deal") await checkStage(data, data.status);
      if (kind === "client")
        data.lookup = [data.name, data.company, data.city]
          .join(" ")
          .toLowerCase();
      if (
        kind === "task" &&
        data.shared &&
        (!leadership(u) || b.client || b.parent)
      )
        fail(403, "Общее событие создаёт руководитель без привязки к клиенту");
      validateDates(data);
      let owner = !leadership(u) ? u.id : required.parse(b.owner || u.id);
      if (u.role !== "Маркетолог") await assignee(owner);
      let client = null,
        parent = null;
      if (kind === "deal") {
        const c = await record(required.parse(b.client), u, "client");
        client = c.id;
        owner = c.owner;
        if (data.status !== "Новая заявка")
          fail(400, "Новая заявка начинается с первого этапа");
      }
      if (kind === "option") {
        const p = await record(required.parse(b.parent), u, "deal");
        if (!p.client) fail(400, "Сначала свяжите сделку с клиентом");
        owner = p.owner;
        parent = p.id;
        client = p.client;
      }
      if (kind === "task") {
        if (b.parent) {
          const p = await record(b.parent, u, "deal");
          parent = p.id;
          client = p.client;
          owner = p.owner;
        } else if (b.client) {
          const c = await record(b.client, u, "client");
          client = c.id;
          owner = c.owner;
        }
      }
      const id = crypto.randomUUID();
      const created = new Date().toISOString();
      await d.batch([
        d
          .prepare(
            "INSERT INTO records (id,kind,owner,parent,client,phone,email,unp,data,version,token,created) VALUES (?,?,?,?,?,?,?,?,?,1,?,?)",
          )
          .bind(
            id,
            kind,
            owner,
            parent,
            client,
            kind === "client" ? phoneKey(data.phone) || null : null,
            kind === "client" && data.email ? data.email.toLowerCase() : null,
            kind === "client" ? data.unp || null : null,
            JSON.stringify(data),
            id,
            created,
          ),
        auditStatement(
          u,
          id,
          owner,
          "Создано",
          (
            {
              client: "Клиент",
              deal: "Заявка",
              option: "Вариант тура",
              task: "Задача",
            } as any
          )[kind],
        ),
      ]);
      return Response.json(await record(id, u));
    }
    const r = await record(required.parse(b.id), u);
    if (b.version !== r.version)
      fail(409, "Запись была изменена. Обновите страницу.");
    if (b.action === "link") {
      if (!leadership(u) || r.kind !== "deal" || r.client)
        fail(403, "Недоступно");
      const c = await record(required.parse(b.client), u, "client");
      const res = await d
        .prepare(
          "UPDATE records SET client=?,version=version+1 WHERE id=? AND version=? AND client IS NULL",
        )
        .bind(c.id, r.id, r.version)
        .run();
      if (!res.meta.changes) fail(409, "Обновите сделку");
      await auditStatement(u, r.id, r.owner, "Связь с клиентом", c.id).run();
      return Response.json({ ok: true });
    }
    if (b.action === "answered" && r.kind === "deal" && !r.data.firstReply)
      return Response.json(
        await save(
          u,
          r,
          { ...r.data, firstReply: new Date().toISOString() },
          "Первый ответ",
          required.parse(b.channel),
        ),
      );
    if (b.action === "delete") {
      if (
        r.kind === "client" &&
        (!leadership(u) ||
          (await d
            .prepare(
              "SELECT 1 FROM crm_threads WHERE client=? UNION ALL SELECT 1 FROM config WHERE id=? UNION ALL SELECT 1 FROM crm_letters WHERE client=? UNION ALL SELECT 1 FROM crm_coupons WHERE client=?",
            )
            .bind(r.id, "rel:" + r.id, r.id, r.id)
            .first()))
      )
        fail(
          403,
          "Нужны права руководителя и отсутствие связей, диалогов, рассылок и купонов",
        );
      if (r.kind === "task" && r.data.shared && !leadership(u))
        fail(403, "Общий календарь ведёт руководитель");
      if (r.data.serviceAccount)
        fail(400, "Сделка с расчётами сохраняется в истории");
      if (r.data.reference || r.data.agencyId)
        fail(400, "Запись связана с сайтом и сохраняется в истории");
      if (r.kind === "booking")
        fail(400, "Бронирование сохраняется в истории. Используйте отмену.");
      const linked = await d
        .prepare("SELECT id FROM records WHERE parent=? OR client=? LIMIT 1")
        .bind(r.id, r.id)
        .first();
      if (linked) fail(400, "Есть связанные записи. Удаление невозможно.");
      const token = crypto.randomUUID();
      const result = await d.batch([
        d
          .prepare("UPDATE records SET token=? WHERE id=? AND version=?")
          .bind(token, r.id, r.version),
        auditStatement(u, r.id, r.owner, "Удалено", r.kind, token),
        d
          .prepare("DELETE FROM records WHERE id=? AND token=?")
          .bind(r.id, token),
        ...(r.kind === "client"
          ? [
              d
                .prepare(
                  "UPDATE crm_queue SET payload='{}',previous=NULL WHERE target=? AND NOT EXISTS(SELECT 1 FROM records WHERE id=?)",
                )
                .bind(r.id, r.id),
              d
                .prepare(
                  "UPDATE audit SET details='Сведения удалены' WHERE record=? AND NOT EXISTS(SELECT 1 FROM records WHERE id=?)",
                )
                .bind(r.id, r.id),
            ]
          : []),
      ]);
      if (!result[0].meta.changes) fail(409, "Запись была изменена");
      return Response.json({ ok: true });
    }
    if (b.action === "assign") {
      if (u.role === "Менеджер")
        fail(403, "Распределение доступно руководителю");
      await assignee(required.parse(b.owner));
      const target: any = await d
        .prepare("SELECT * FROM employees WHERE id=? AND active=1")
        .bind(required.parse(b.owner))
        .first();
      if (!target) fail(400, "Сотрудник не найден");
      if (r.kind === "deal") {
        await d.batch([
          d
            .prepare(
              "UPDATE records SET owner=?,data=json_set(data,'$.review',0),version=version+1 WHERE id=? OR parent=?",
            )
            .bind(target.id, r.id, r.id),
          auditStatement(
            u,
            r.id,
            target.id,
            "Ответственный за сделку",
            target.name,
          ),
        ]);
        return Response.json({ ok: true });
      }
      if (r.kind !== "client") fail(400, "Выберите клиента или сделку");
      await d.batch([
        d
          .prepare(
            "UPDATE records SET owner=?,version=version+1 WHERE id=? OR client=?",
          )
          .bind(target.id, r.id, r.id),
        auditStatement(u, r.id, target.id, "Передача клиента", target.name),
      ]);
      return Response.json({ ok: true });
    }
    if (b.action === "service" || b.action === "settle") {
      if (
        r.kind !== "deal" ||
        r.data.product === "Туры" ||
        r.data.reference?.startsWith("BR-") ||
        !r.client
      )
        fail(400, "Используйте расчёты связанной брони или укажите клиента");
      if (
        await d
          .prepare("SELECT 1 FROM records WHERE kind='booking' AND parent=?")
          .bind(r.id)
          .first()
      )
        fail(400, "Используйте расчёты брони");
      let account = r.data.serviceAccount;
      let message = "";
      if (b.action === "service") {
        const v = z
          .object({ price: num.positive(), discount: num, rate })
          .parse(b.data);
        if (
          account?.entries?.length ||
          v.discount >= v.price ||
          (r.data.currency === "BYN" && v.rate !== 1)
        )
          fail(400, "Проверьте цену, курс и ранее внесённые операции");
        const net = round(v.price - v.discount);
        if (net <= 0) fail(400, "Проверьте итог");
        account = {
          ...v,
          net,
          currency: r.data.currency,
          entries: [],
          paid: 0,
          returned: 0,
          balance: net,
          gross: round(net * v.rate),
        };
        message = "Стоимость " + net + " " + account.currency;
      } else {
        const p = z
          .object({
            type: z.enum(["Поступление", "Возврат"]),
            date,
            amount: num.positive(),
            basis: required.max(240),
          })
          .parse(b.data);
        if (!account || p.date > today() || round(p.amount) !== p.amount)
          fail(400, "Проверьте дату и сумму");
        const refund = p.type === "Возврат";
        const paid = round(account.paid + (refund ? -p.amount : p.amount));
        if (
          paid < 0 ||
          paid > account.net ||
          (!refund && lost.includes(r.data.status))
        )
          fail(400, "Сумма превышает доступный остаток или сделка закрыта");
        account = {
          ...account,
          entries: [
            ...account.entries,
            { ...p, actor: u.name, at: new Date().toISOString() },
          ],
          paid,
          balance: round(account.net - paid),
          returned: round(account.returned + (refund ? p.amount : 0)),
        };
        message = p.type + " " + p.amount + " " + account.currency;
      }
      return Response.json(
        await save(
          u,
          r,
          { ...r.data, serviceAccount: account },
          "Расчёты по услуге",
          message,
        ),
      );
    }
    if (b.action === "stage") {
      if (r.kind !== "deal") fail(400, "Ожидалась заявка");
      const status = required.parse(b.status);
      await checkStage(r.data, status);
      if (
        r.data.serviceAccount &&
        status === "Успешно завершена" &&
        r.data.serviceAccount.balance > 0
      )
        fail(400, "Проверьте остаток оплаты за услугу");
      if (
        r.data.serviceAccount &&
        lost.includes(status) &&
        r.data.serviceAccount.paid > 0
      )
        fail(400, "Сначала внесите возврат");
      if (
        lost.includes(status) &&
        (await d
          .prepare(
            "SELECT id FROM records WHERE parent=? AND kind='booking' AND json_extract(data,'$.status')!='Отменено' LIMIT 1",
          )
          .bind(r.id)
          .first())
      )
        fail(400, "Сначала отмените действующее бронирование");
      if (lost.includes(status) && !String(b.reason || "").trim())
        fail(400, "Укажите причину отказа");
      if (
        status === "Успешно завершена" &&
        r.data.reference?.startsWith("BR-") &&
        !(await d
          .prepare(
            "SELECT 1 FROM stage_reservations WHERE reference=? AND status='confirmed' AND payment='paid'",
          )
          .bind(r.data.reference)
          .first())
      )
        fail(400, "Проверьте подтверждение и оплату брони на сайте");
      if (
        status === "Успешно завершена" &&
        r.data.product === "Туры" &&
        !r.data.reference
      ) {
        const bookings = await d
          .prepare("SELECT data FROM records WHERE parent=? AND kind='booking'")
          .bind(r.id)
          .all();
        if (
          !bookings.results.some(
            (v: any) => JSON.parse(v.data).status === "Поездка завершена",
          )
        )
          fail(400, "Сначала завершите поездку в бронировании");
      }
      return Response.json(
        await save(
          u,
          r,
          {
            ...r.data,
            status,
            reason: lost.includes(status)
              ? String(b.reason).slice(0, 4000)
              : "",
          },
          "Этап изменён",
          r.data.status + " → " + status + (b.reason ? " · " + b.reason : ""),
        ),
      );
    }
    if (b.action === "book") {
      if (r.kind !== "option") fail(400, "Выберите вариант тура");
      if (r.data.validUntil < today())
        fail(400, "Срок предложения истёк. Обновите вариант тура.");
      const deal = await record(r.parent, u, "deal");
      const client = await record(r.client, u, "client");
      if (deal.data.serviceAccount || deal.data.reference?.startsWith("BR-"))
        fail(400, "По сделке уже ведутся отдельные расчёты");
      await checkStage(deal.data, "Бронирование");
      if (lost.includes(deal.data.status))
        fail(400, "Заявка закрыта с отказом");
      const id = "booking-" + r.id;
      const data = {
        ...r.data,
        number:
          "VT-" +
          today().slice(0, 4) +
          "-" +
          crypto.randomUUID().slice(0, 6).toUpperCase(),
        optionId: r.id,
        status: "Черновик",
        supplierConfirmation: "",
        supplierCost: round(r.data.price * 0.88),
        prepayDue: today(),
        prepayAmount: round(r.data.price * 0.3),
        finalDue: r.data.start,
        tourists: [{ name: client.data.name, birthDate: "" }],
        payments: [],
        services: [
          r.data.flight,
          r.data.meal,
          r.data.transfer,
          r.data.insurance,
        ].join("; "),
        cancelReason: "",
      };
      const token = crypto.randomUUID();
      await d.batch([
        d
          .prepare(
            "INSERT INTO records (id,kind,owner,parent,client,data,version,token,created) VALUES (?,'booking',?,?,?,?,1,?,?)",
          )
          .bind(
            id,
            r.owner,
            r.parent,
            r.client,
            JSON.stringify(data),
            token,
            new Date().toISOString(),
          ),
        d
          .prepare(
            "UPDATE records SET data=json_set(data,'$.status','Бронирование'),version=version+1 WHERE id=?",
          )
          .bind(r.parent),
        auditStatement(u, id, r.owner, "Бронирование создано", data.number),
        auditStatement(
          u,
          r.parent,
          r.owner,
          "Этап изменён",
          deal.data.status + " → Бронирование",
        ),
      ]);
      return Response.json(await record(id, u));
    }
    if (b.action === "payment") {
      if (r.kind !== "booking") fail(400, "Укажите бронирование");
      const p = z
        .object({
          type: z.enum([
            "Поступление",
            "Оплата поставщику",
            "Возврат клиенту",
            "Возврат от поставщика",
          ]),
          amount: num.positive(),
          currency,
          rate,
          date,
          method: required,
          note: text,
        })
        .parse(b.data);
      if (p.currency === "BYN" && p.rate !== 1)
        fail(400, "Курс белорусского рубля равен 1");
      if (p.date > today()) fail(400, "Платёж нельзя провести будущей датой");
      const f = finance(r.data);
      const amount = round((p.amount * p.rate) / r.data.rate);
      if (amount <= 0) fail(400, "Сумма слишком мала");
      if (
        p.type === "Поступление" &&
        (r.data.status === "Отменено" || amount > f.balance + 0.001)
      )
        fail(400, "Сумма превышает остаток или бронирование отменено");
      if (
        p.type === "Оплата поставщику" &&
        (r.data.status === "Отменено" || amount > f.supplierBalance + 0.001)
      )
        fail(400, "Сумма превышает задолженность поставщику");
      if (
        (p.type === "Возврат клиенту" && amount > f.paid + 0.001) ||
        (p.type === "Возврат от поставщика" && amount > f.supplierPaid + 0.001)
      )
        fail(400, "Возврат превышает поступившую сумму");
      const payment = {
        ...p,
        id: crypto.randomUUID(),
        bookingAmount: amount,
        status: "Проведён",
      };
      return Response.json(
        await save(
          u,
          r,
          { ...r.data, payments: [...r.data.payments, payment] },
          "Платёж проведён",
          p.type + " · " + p.amount + " " + p.currency,
        ),
      );
    }
    if (b.action === "update") {
      let data = schemas[r.kind].parse(b.data);
      validateDates(data);
      if (r.kind === "client") {
        data = {
          ...r.data,
          ...data,
          communications: r.data.communications,
          lookup: [data.name, data.company, data.city].join(" ").toLowerCase(),
        };
        for (const [key, related] of [
          ["phone", ["Viber", "WhatsApp"]] as const,
          ["email", ["Email"]] as const,
        ]) {
          if (r.data[key] === data[key]) continue;
          if (data.verified) delete data.verified[key];
          for (const channel of related)
            if (data.consent) delete data.consent[channel];
        }
      }
      if (
        r.kind === "task" &&
        (data.shared || r.data.shared) &&
        (!leadership(u) || r.client || r.parent)
      )
        fail(403, "Изменение общего календаря доступно руководителю");
      if (r.kind === "deal") {
        data = { ...r.data, ...data };
        if (
          r.data.serviceAccount &&
          (data.product !== r.data.product || data.currency !== r.data.currency)
        )
          fail(400, "Валюта и продукт зафиксированы расчётами");
        data.status = r.data.status;
        data.reason = r.data.reason;
        await checkStage(data, data.status);
      }
      if (r.kind === "booking") {
        data.payments = r.data.payments;
        data.optionId = r.data.optionId;
        if (
          r.data.status === "Поездка завершена" ||
          r.data.status === "Отменено"
        )
          fail(
            400,
            "Закрытое бронирование нельзя редактировать; возвраты доступны в оплатах",
          );
        if (
          r.data.payments.length &&
          (data.currency !== r.data.currency || data.rate !== r.data.rate)
        )
          fail(400, "Валюта и курс зафиксированы первым платежом");
        const f = finance({ ...data, payments: r.data.payments });
        if (f.paid > data.price || f.supplierPaid > data.supplierCost)
          fail(400, "Стоимость не может быть меньше уже оплаченной суммы");
        if (data.prepayAmount > data.price || data.prepayDue > data.finalDue)
          fail(400, "Проверьте сумму предоплаты и сроки");
        if (data.status === "Подтверждено" && !data.supplierConfirmation)
          fail(400, "Укажите подтверждение поставщика");
        if (data.status === "Отменено" && !data.cancelReason)
          fail(400, "Укажите причину отмены");
        if (
          data.status === "Поездка завершена" &&
          (r.data.status !== "Подтверждено" ||
            data.end > today() ||
            f.balance > 0.01)
        )
          fail(
            400,
            "Для завершения нужны подтверждение, окончание поездки и полная оплата клиентом",
          );
      }
      const changes = Object.keys(data)
        .filter((k) => JSON.stringify(data[k]) !== JSON.stringify(r.data[k]))
        .map((k) => {
          const label =
            fields[r.kind]?.find((f) => f[0] === k)?.[1] ||
            ({ status: "Статус", tourists: "Туристы" } as any)[k] ||
            k;
          return (
            label +
            ": " +
            String(
              typeof r.data[k] === "object"
                ? JSON.stringify(r.data[k])
                : (r.data[k] ?? "—"),
            ).slice(0, 300) +
            " → " +
            String(
              typeof data[k] === "object" ? JSON.stringify(data[k]) : data[k],
            ).slice(0, 300)
          );
        })
        .join("; ");
      return Response.json(
        await save(u, r, data, "Изменено", changes || "Без изменений"),
      );
    }

    if (b.action === "communication") {
      if (r.kind !== "client") fail(400, "Укажите клиента");
      const note = required.parse(b.text);
      return Response.json(
        await save(
          u,
          r,
          {
            ...r.data,
            communications: [
              ...(r.data.communications || []),
              {
                id: crypto.randomUUID(),
                date: new Date().toISOString(),
                text: note,
                author: u.name,
              },
            ],
          },
          "Общение",
          note,
        ),
      );
    }
    fail(400, "Неизвестное действие");
  } catch (e) {
    return error(e);
  }
}
