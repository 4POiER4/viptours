import { schedule } from "@/crm/campaigns";
import { env } from "cloudflare:workers";
import { z } from "zod";
import { db, employee, leadership, ApiError } from "@/crm/access";
import { phoneKey } from "@/crm/products";
import { readBody } from "@/lib/stage-api";
import { error } from "../route";

const uuid = z.string().uuid();
const text = z.string().trim().max(250);
const row = z.object({
  name: text,
  email: text,
  phone: text,
  company: text,
  unp: text,
  city: text.default(""),
  externalId: text.default(""),
  segment: text.default(""),
});
const input = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("upload"),
    job: uuid,
    source: text.min(1),
    total: z.number().int().min(1).max(100000),
    offset: z.number().int().nonnegative(),
    rows: z.array(row).min(1).max(500),
  }),
  z.object({ action: z.enum(["start", "pause", "undo"]), job: uuid }),
  z.object({
    action: z.literal("review"),
    job: uuid,
    line: z.number().int().positive(),
    target: text,
    version: z.number().int().optional(),
  }),
]);
const json = (value: unknown) =>
  Response.json(value, { headers: { "Cache-Control": "no-store" } });
const sql = (s: string, ...v: unknown[]) =>
  db()
    .prepare(s)
    .bind(...v);
const guard = async () => {
  const u = await employee();
  if (!leadership(u)) throw new ApiError(403, "Нужны права руководителя");
  return u;
};
const match = `(r.phone=nullif(json_extract(q.payload,'$.phone'),'') OR r.email=nullif(json_extract(q.payload,'$.email'),'') OR r.unp=nullif(json_extract(q.payload,'$.unp'),'') OR (json_extract(r.data,'$.externalId')<>'' AND json_extract(r.data,'$.externalId')=nullif(json_extract(q.payload,'$.externalId'),'')))`;
export async function GET(req: Request) {
  try {
    await guard();
    const p = new URL(req.url).searchParams,
      id = p.get("job");
    if (!id)
      return json(
        (
          await sql(
            "SELECT * FROM crm_jobs ORDER BY created DESC LIMIT 50",
          ).all()
        ).results,
      );
    const offset = z.coerce
      .number()
      .int()
      .min(0)
      .max(100000)
      .parse(p.get("offset") || 0);
    const report = p.has("report");
    const rows = (
      await sql(
        "SELECT line,result,payload,target FROM crm_queue WHERE job=? " +
          (report ? "" : "AND result IN ('Проверить','Ошибка')") +
          " ORDER BY line LIMIT ? OFFSET ?",
        id,
        report ? 1000 : 20,
        offset,
      ).all<any>()
    ).results;
    const matches = report
      ? []
      : (
          await sql(
            `SELECT q.line,r.id,r.version,r.data FROM crm_queue q JOIN records r ON ${match} WHERE q.job=? AND q.line IN (SELECT value FROM json_each(?)) AND r.kind='client' LIMIT 80`,
            id,
            JSON.stringify(rows.map((r) => r.line)),
          ).all<any>()
        ).results;
    return json({
      rows,
      matches: matches.map((r) => ({ ...r, data: JSON.parse(r.data) })),
      totals: (
        await sql(
          "SELECT result,count(*) n FROM crm_queue WHERE job=? GROUP BY result",
          id,
        ).all()
      ).results,
    });
  } catch (e) {
    return error(e);
  }
}
async function tick() {
  const j = await sql(
    "SELECT * FROM crm_jobs WHERE state IN ('В работе','Откат') ORDER BY created LIMIT 1",
  ).first<any>();
  if (!j) return false;
  const end = Math.min(j.done + 500, j.total);
  const range =
    "job=? AND line>? AND line<=? AND EXISTS(SELECT 1 FROM crm_jobs WHERE id=? AND state=? AND done=?)";
  const args = [j.id, j.done, end, j.id, j.state, j.done];
  const undo = j.state === "Откат";
  try {
    const actions = undo
      ? [
          sql(
            `UPDATE records SET data=json_extract(q.previous,'$.data'),phone=json_extract(q.previous,'$.phone'),email=json_extract(q.previous,'$.email'),unp=json_extract(q.previous,'$.unp'),version=version+1,token='undo:'||q.id FROM crm_queue q WHERE ${range} AND q.result='Дополнено' AND records.id=q.target AND records.version=q.revision AND records.token=q.id`,
            ...args,
          ),
          sql(
            `DELETE FROM records WHERE id IN (SELECT target FROM crm_queue WHERE ${range} AND result='Добавлено') AND version=1 AND NOT EXISTS(SELECT 1 FROM records child WHERE child.client=records.id) AND NOT EXISTS(SELECT 1 FROM crm_threads WHERE client=records.id) AND NOT EXISTS(SELECT 1 FROM crm_letters WHERE client=records.id) AND NOT EXISTS(SELECT 1 FROM crm_coupons WHERE client=records.id) AND NOT EXISTS(SELECT 1 FROM config WHERE id='rel:'||records.id)`,
            ...args,
          ),
          sql(
            `UPDATE crm_queue SET result=CASE WHEN EXISTS(SELECT 1 FROM records WHERE id=crm_queue.target AND token!='undo:'||crm_queue.id) THEN 'Сохранено после изменений' ELSE 'Отменено' END,previous=NULL,payload='{}' WHERE ${range}`,
            ...args,
          ),
        ]
      : [
          sql(
            `INSERT OR IGNORE INTO records(id,kind,owner,phone,email,unp,data,token,created)
 SELECT 'bulk:'||id,'client',?,nullif(json_extract(payload,'$.phone'),''),nullif(json_extract(payload,'$.email'),''),nullif(json_extract(payload,'$.unp'),''),payload,id,? FROM crm_queue WHERE ${range} AND result='Ожидает' ORDER BY line`,
            j.owner,
            j.created,
            ...args,
          ),
          sql(
            `UPDATE crm_queue SET result=CASE WHEN EXISTS(SELECT 1 FROM records WHERE id='bulk:'||crm_queue.id) THEN 'Добавлено' ELSE 'Проверить' END,target=CASE WHEN EXISTS(SELECT 1 FROM records WHERE id='bulk:'||crm_queue.id) THEN 'bulk:'||id END WHERE ${range} AND result='Ожидает'`,
            ...args,
          ),
        ];
    await db().batch([
      ...actions,
      sql(
        "UPDATE crm_jobs SET done=?,state=? WHERE id=? AND done=? AND state=?",
        end,
        end === j.total ? (undo ? "Отменено" : "Готово") : j.state,
        j.id,
        j.done,
        j.state,
      ),
    ]);
  } catch (e) {
    await sql(
      "UPDATE crm_jobs SET state=? WHERE id=? AND state=?",
      undo ? "Сбой отката" : "Сбой",
      j.id,
      j.state,
    ).run();
    throw e;
  }
  return true;
}
export async function POST(req: Request) {
  try {
    if (
      env.CRM_JOB_SECRET &&
      req.headers.get("x-crm-job") === env.CRM_JOB_SECRET
    ) {
      const more = await tick();
      if (!more) await schedule();
      return json({ more });
    }
    const u = await guard();
    if (
      !req.headers.get("content-type")?.startsWith("application/json") ||
      (req.headers.get("origin") &&
        req.headers.get("origin") !== new URL(req.url).origin)
    )
      throw new ApiError(403, "Недопустимый запрос");
    const q = input.parse(
      JSON.parse(await (await readBody(req, 1800000)).text()),
    );
    const now = new Date().toISOString();
    const log = sql(
      "INSERT INTO audit VALUES(?,?,?,?,?,?,?)",
      crypto.randomUUID(),
      q.job,
      u.id,
      u.name,
      "Импорт",
      q.action,
      now,
    );
    if (q.action === "upload") {
      if (q.offset + q.rows.length > q.total)
        throw new ApiError(400, "Проверьте размер партии");
      const rows = q.rows.map((v) => {
        const phone = phoneKey(v.phone),
          email = v.email.toLowerCase(),
          segment =
            v.segment ||
            (v.company || v.unp
              ? /тур|travel/i.test(v.company)
                ? "Турагентство"
                : "Компания"
              : "B2C");
        const bad =
          !v.name ||
          !(phone || email || v.unp) ||
          (phone && !/^\d{9,15}$/.test(phone)) ||
          (v.phone && !phone) ||
          (email && !z.string().email().safeParse(email).success) ||
          (v.unp && !/^\d{9}$/.test(v.unp));
        const ambiguous =
          !["Турагентство", "Компания", "B2C"].includes(segment) ||
          (segment === "B2C" && (v.company || v.unp)) ||
          (segment !== "B2C" && !v.company);
        return {
          data: {
            ...v,
            lookup: [v.name, v.company, v.city].join(" ").toLowerCase(),
            phone,
            email,
            segment,
            channel: email ? "Email" : "Телефон",
            source: q.source,
            communications: [],
            notes: "",
            preferences: "",
          },
          result: bad ? "Ошибка" : ambiguous ? "Проверить" : "Ожидает",
        };
      });
      const result = await db().batch([
        sql(
          "INSERT OR IGNORE INTO crm_jobs(id,owner,source,state,total,created) VALUES(?,?,?,'Загрузка',?,?)",
          q.job,
          u.id,
          q.source,
          q.total,
          now,
        ),
        sql(
          `INSERT OR IGNORE INTO crm_queue(id,job,line,payload,result)
 SELECT ?||':'||(?+key+1),?,?+key+1,json_extract(value,'$.data'),json_extract(value,'$.result') FROM json_each(?) WHERE EXISTS(SELECT 1 FROM crm_jobs WHERE id=? AND state='Загрузка' AND owner=? AND total=? AND source=?)`,
          q.job,
          q.offset,
          q.job,
          q.offset,
          JSON.stringify(rows),
          q.job,
          u.id,
          q.total,
          q.source,
        ),
        sql(
          `SELECT id FROM crm_jobs WHERE id=? AND owner=? AND state='Загрузка' AND total=? AND source=?`,
          q.job,
          u.id,
          q.total,
          q.source,
        ),
      ]);
      if (!result[2].results.length)
        throw new ApiError(409, "Эта партия уже обработана");
      return json({ ok: true });
    }
    const job = await sql(
      "SELECT * FROM crm_jobs WHERE id=?",
      q.job,
    ).first<any>();
    if (!job) throw new ApiError(404, "Нет партии");
    if (q.action === "review") {
      if (job.state !== "Готово")
        throw new ApiError(409, "Дождитесь окончания");
      const entry = await sql(
        "SELECT * FROM crm_queue WHERE job=? AND line=? AND result IN ('Ошибка','Проверить')",
        q.job,
        q.line,
      ).first<any>();
      if (!entry) throw new ApiError(409, "Строка уже разобрана");
      if (!q.target) {
        await db().batch([
          sql(
            "UPDATE crm_queue SET result='Пропущено' WHERE id=? AND result IN ('Ошибка','Проверить')",
            entry.id,
          ),
          log,
        ]);
        return json({ ok: true });
      }
      const c = await sql(
        `SELECT r.* FROM records r JOIN crm_queue q ON ${match} WHERE r.kind='client' AND q.id=? AND r.id=? AND q.result='Проверить'`,
        entry.id,
        q.target,
      ).first<any>();
      if (!c || c.version !== q.version)
        throw new ApiError(409, "Проверьте совпадение заново");
      const v = JSON.parse(entry.payload),
        data = JSON.parse(c.data);
      for (const key of [
        "phone",
        "email",
        "company",
        "city",
        "unp",
        "externalId",
      ])
        if (!data[key] && v[key]) data[key] = v[key];
      const [res] = await db().batch([
        sql(
          `UPDATE records SET phone=?,email=?,unp=?,data=?,version=version+1,token=? WHERE id=? AND version=? AND EXISTS(SELECT 1 FROM crm_jobs WHERE id=? AND state='Готово') AND EXISTS(SELECT 1 FROM crm_queue WHERE id=? AND result='Проверить')`,
          phoneKey(data.phone) || null,
          data.email?.toLowerCase() || null,
          data.unp || null,
          JSON.stringify(data),
          entry.id,
          c.id,
          c.version,
          q.job,
          entry.id,
        ),
        sql(
          "UPDATE crm_queue SET target=?,previous=?,revision=?,result='Дополнено' WHERE id=? AND changes()=1",
          c.id,
          JSON.stringify(c),
          c.version + 1,
          entry.id,
        ),
        log,
      ]);
      if (!res.meta.changes) throw new ApiError(409, "Обновите страницу");
      return json({ ok: true });
    }
    const undo = q.action === "undo";
    const valid = undo
      ? ["Готово", "Приостановлено", "Сбой", "Сбой отката", "Загрузка"]
      : q.action === "pause"
        ? ["В работе"]
        : ["Приостановлено", "Сбой", "Загрузка"];
    if (!valid.includes(job.state))
      throw new ApiError(409, "Обновите состояние партии");
    if (
      !undo &&
      job.state === "Загрузка" &&
      (await sql("SELECT count(*) n FROM crm_queue WHERE job=?", q.job).first(
        "n",
      )) !== job.total
    )
      throw new ApiError(400, "Загрузка не завершена");
    await db().batch([
      sql(
        "UPDATE crm_jobs SET state=?,done=? WHERE id=? AND state=?",
        undo ? "Откат" : q.action === "pause" ? "Приостановлено" : "В работе",
        undo && job.state !== "Сбой отката" ? 0 : job.done,
        q.job,
        job.state,
      ),
      log,
    ]);
    return json({ ok: true });
  } catch (e) {
    return error(e);
  }
}
