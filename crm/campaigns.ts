import { z } from "zod";
import { db, config, ApiError } from "./access";
import { today } from "./model";
import { channels } from "./products";
export const triggers = [
  "Акция",
  "День рождения",
  "Годовщина",
  "После поездки",
  "Виза",
  "Полис",
  "Без покупок",
] as const;
const url = z
  .union([z.literal(""), z.string().url().startsWith("https://").max(500)])
  .default("");
export const campaign = z.object({
  id: z.string().uuid(),
  channel: z.enum(channels as [string, ...string[]]),
  segment: z.enum(["B2C", "Турагентство", "Компания"]),
  message: z.string().trim().min(3).max(2500),
  when: z.string().datetime(),
  trigger: z.enum(triggers),
  link: url,
  image: url,
  interval: z.coerce.number().int().min(1).max(365),
  days: z.coerce.number().int().min(0).max(3650),
  coupon: z.coerce.number().int().min(0).max(50).default(0),
  interest: z.string().trim().max(80).default(""),
});
type Plan = z.infer<typeof campaign>;
export const prep = (s: string, ...v: unknown[]) =>
  db()
    .prepare(s)
    .bind(...v);
export function eligible(p: Plan) {
  const now = today();
  const date = new Date(Date.parse(now) + p.days * 86400000)
    .toISOString()
    .slice(0, 10);
  const past = new Date(Date.parse(now) - p.days * 86400000)
    .toISOString()
    .slice(0, 10);
  const recent = `(SELECT MAX(coalesce(NULLIF(json_extract(b.data,'$.end'),''),s.return_date,s.departure)) FROM records b LEFT JOIN stage_reservations s ON s.reference=json_extract(b.data,'$.reference') WHERE b.client=c.id AND ((b.kind='booking' AND json_extract(b.data,'$.status')='Поездка завершена') OR (s.status='confirmed' AND s.payment='paid')))`;
  const trigger = {
    Акция: "1",
    "День рождения": `substr(json_extract(c.data,'$.birthday'),6)='${now.slice(5)}'`,
    Годовщина: `substr(json_extract(c.data,'$.anniversary'),6)='${now.slice(5)}'`,
    Виза: `json_extract(c.data,'$.visaUntil')='${date}'`,
    Полис: `json_extract(c.data,'$.policyUntil')='${date}'`,
    "После поездки": recent + "='" + past + "'",
    "Без покупок": recent + "<='" + past + "'",
  }[p.trigger];
  const key = p.trigger === "Акция" ? p.id : p.id + ":" + now;
  return {
    key,
    sql: ` FROM records c WHERE c.kind='client' AND json_extract(c.data,'$.segment')=? AND json_extract(c.data,?)=1
 AND (?='' OR instr(lower(json_extract(c.data,'$.preferences')),lower(?))>0)
 AND ${p.channel === "Email" ? "c.email IS NOT NULL" : p.channel === "WhatsApp" || p.channel === "Viber" ? "c.phone IS NOT NULL" : "json_extract(c.data,?)>''"}
 AND ${trigger} AND NOT EXISTS(SELECT 1 FROM crm_letters l WHERE l.client=c.id AND l.channel=? AND (l.id=?||':'||c.id OR (l.created>=? AND l.state='Подготовлено')))
 AND NOT EXISTS(SELECT 1 FROM crm_letters l WHERE l.client=c.id AND l.campaign=? AND l.created>=?)`,
    args: [
      p.segment,
      "$.consent." + p.channel + ".allow",
      p.interest,
      p.interest,
      ...(["Instagram", "Telegram"].includes(p.channel)
        ? ["$.addresses." + p.channel]
        : []),
      p.channel,
      key,
      new Date(Date.now() - p.interval * 86400000).toISOString(),
      p.id,
      p.trigger === "Акция"
        ? ""
        : new Date(
            Date.now() -
              (["День рождения", "Годовщина"].includes(p.trigger)
                ? 300
                : Math.max(1, p.days)) *
                86400000,
          ).toISOString(),
    ],
  };
}
export async function schedule() {
  const plans = await config<(Plan & { active: boolean; last?: string })[]>(
    "plans",
    [],
  );
  for (const p of plans.filter(
    (p) =>
      p.active &&
      p.when <= new Date().toISOString() &&
      p.last !== today() &&
      (p.trigger !== "Акция" || !p.last),
  )) {
    const e = eligible(p),
      now = new Date().toISOString();
    const statements = [
      prep(
        `INSERT OR IGNORE INTO crm_letters(id,campaign,client,channel,created,state,coupon)
 SELECT ?||':'||c.id,?,c.id,?,?,'Подготовлено',CASE WHEN ?>0 THEN 'VT-P-'||upper(hex(randomblob(10))) END ${e.sql} AND EXISTS(SELECT 1 FROM config,json_each(data) j WHERE config.id='plans' AND json_extract(j.value,'$.id')=? AND json_extract(j.value,'$.active')=1)`,
        e.key,
        p.id,
        p.channel,
        now,
        p.coupon,
        ...e.args,
        p.id,
      ),
    ];
    if (p.coupon) {
      const ends = new Date(Date.now() + 30 * 86400000)
        .toISOString()
        .slice(0, 10);
      statements.push(
        prep(
          `INSERT INTO crm_coupons SELECT l.coupon,l.client,json_object('code',l.coupon,'mode','percent','value',?,'starts',?,'ends',?,'minimum',0,'services',json('[]'),'active',1,'limit',1,'agencyId','','audience','public'),? FROM crm_letters l WHERE l.campaign=? AND l.created=? AND l.coupon IS NOT NULL`,
          p.coupon,
          today(),
          ends,
          now,
          p.id,
          now,
        ),
      );
    }
    statements.push(
      prep(
        `UPDATE config SET data=json_set(data,'$['||(SELECT key FROM json_each(data) WHERE json_extract(value,'$.id')=?)||'].last',?) WHERE id='plans' AND EXISTS(SELECT 1 FROM json_each(data) WHERE json_extract(value,'$.id')=?)`,
        p.id,
        today(),
        p.id,
      ),
    );
    await db().batch(statements);
  }
}
export async function issue(client: string, terms: unknown) {
  const input = z
    .object({
      value: z.coerce.number().int().positive().max(100000),
      mode: z.enum(["fixed", "percent"]),
      minimum: z.coerce.number().int().nonnegative().max(100000),
      ends: z.string().date(),
      service: z.enum([
        "",
        "flight",
        "bus",
        "tour",
        "visa",
        "translation",
        "hotel",
        "excursion",
        "custom",
      ]),
    })
    .parse(terms);
  if (input.ends < today() || (input.mode === "percent" && input.value > 100))
    throw new ApiError(400, "Проверьте размер скидки и дату");
  const code =
    "VT-P-" +
    crypto.randomUUID().replaceAll("-", "").slice(0, 20).toUpperCase();
  return prep(
    "INSERT INTO crm_coupons VALUES(?,?,?,?)",
    code,
    client,
    JSON.stringify({
      ...input,
      code,
      starts: today(),
      active: true,
      limit: 1,
      services: input.service ? [input.service] : [],
      agencyId: "",
      audience: "public",
    }),
    new Date().toISOString(),
  );
}
