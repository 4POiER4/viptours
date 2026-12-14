import { z } from "zod";
import { db, availableEmployees, config } from "./access";
import { initial, type Rules } from "./rules";
import { phoneKey } from "./products";
import { tokenHash } from "@/lib/site-auth";

const categories: Record<string, string> = {
  tour: "Туры",
  custom: "Туры",
  bus: "Туры",
  visa: "Визы",
  flight: "Авиабилеты",
  hotel: "Отели",
  excursion: "Экскурсии",
  translation: "Переводы",
};
export type Ad = {
  id: string;
  format?: string;
  platform: string;
  campaign: string;
  manager: string;
  product: string;
  promo: string;
  spend: number;
  clicks: number;
  views: number;
  creative: string;
  start: string;
  end: string;
  active: boolean;
};
type Lead = {
  reference: string;
  name: string;
  contact: string;
  subject: string;
  slug: string;
  service: string;
  destination: string;
  departure: string;
  adults: number;
  children: number;
  nights: number;
  amount: number;
  source: string;
  campaign: string;
  agency: string | null;
  promo: string | null;
  created: string;
  details: string;
  dialog: string;
};
export const webQuery = `SELECT reference,name,contact,tour_name subject,service,destination,departure,adults,children,nights,total_byn amount,source,campaign,agency_id agency,promo,created_at created,details,dialog,tour_slug slug FROM tour_requests
 UNION ALL SELECT reference,json_extract(travelers,'$[0]'),contact,name,kind,route,departure,participants,0,0,price,source,campaign,agency_id,promo,created_at,fare,'',offer FROM stage_reservations`;
const trail = z
  .array(
    z.object({
      campaign: z.string().max(160),
      at: z.string().datetime(),
      click: z.string().max(150),
      qr: z.string().max(80),
    }),
  )
  .max(12);
export async function syncIntake(
  ref?: string,
  touches: z.infer<typeof trail> = [],
) {
  const d = db();
  const leads = await d
    .prepare(
      "SELECT * FROM (" +
        webQuery +
        ") w WHERE NOT EXISTS(SELECT 1 FROM records r WHERE r.id='web:'||w.reference)" +
        (ref ? " AND reference=?" : "") +
        " ORDER BY created LIMIT 20",
    )
    .bind(...(ref ? [ref] : []))
    .all<Lead>();
  if (!leads.results.length) return;
  const ads = await config<Ad[]>("ads", []);
  const managers = (
    await d
      .prepare(
        "SELECT e.id,count(r.id) workload FROM (" +
          availableEmployees +
          ") e LEFT JOIN records r ON r.owner=e.id AND r.kind='deal' AND json_extract(r.data,'$.status') NOT IN ('Успешно завершена','Отказ','Отмена','Возврат') WHERE e.role='Менеджер' GROUP BY e.id ORDER BY workload,e.id",
      )
      .all<{ id: string; workload: number }>()
  ).results;
  const rules = await config<Rules>("rules", initial);
  const routing = await config<Record<string, string[]>>("routing", {});
  for (const l of leads.results) {
    const company = l.agency
      ? await d
          .prepare("SELECT name,phone,email,unp FROM stage_agencies WHERE id=?")
          .bind(l.agency)
          .first<{ name: string; phone: string; email: string; unp: string }>()
      : null;
    const name = company?.name || l.name || "Без имени";
    const email =
      company?.email.toLowerCase() ??
      (l.contact.includes("@") ? l.contact.trim().toLowerCase() : "");
    const phone = company?.phone ?? (email ? "" : l.contact);
    const number = phoneKey(phone);
    // Older individual requests shared one slug for both journeys.
    const excursion =
      l.service === "custom" &&
      (l.slug === "custom-excursion" ||
        (l.slug === "custom" && l.subject === "Индивидуальная экскурсия"));
    const product = excursion ? categories.excursion : (categories[l.service] ?? "Обращения");
    const parts = l.campaign.split(" / ");
    const choices = ads.filter(
      (a) =>
        a.active &&
        (!a.product || a.product === product) &&
        (!a.start || l.created.slice(0, 10) >= a.start) &&
        (!a.end || l.created.slice(0, 10) <= a.end) &&
        (parts.includes("ad=" + a.id) || (a.promo && l.promo === a.promo)),
    );
    const ad = choices.find((a) => parts.includes("ad=" + a.id)) || choices[0];
    const matches = (
      await d
        .prepare(
          "SELECT id,owner,data FROM records WHERE kind='client' AND (phone=? OR email=? OR unp=? OR json_extract(data,'$.agencyId')=?)",
        )
        .bind(number || null, email || null, company?.unp || null, l.agency)
        .all<{ id: string; owner: string; data: string }>()
    ).results;
    const existing = matches[0];
    const known = existing && JSON.parse(existing.data);
    const conflict =
      matches.length > 1 ||
      (!!known &&
        (company
          ? known.agencyId !== l.agency
          : known.segment !== "B2C" ||
            known.name.toLowerCase().trim() !== name.toLowerCase().trim()));
    const byAd = managers.find(
      (m) =>
        m.id === ad?.manager &&
        (!routing[m.id] || routing[m.id].includes(product)),
    );
    const available = managers
      .filter((m) => !routing[m.id] || routing[m.id].includes(product))
      .sort((a, b) => a.workload - b.workload);
    const prior = available.find((m) => m.id === existing?.owner);
    const review =
      (!!byAd &&
        !!prior &&
        byAd.id !== prior.id &&
        rules.conflict === "review") ||
      conflict ||
      (!ad && !!l.campaign) ||
      (!!ad && !byAd) ||
      l.service === "feedback";
    const chosen = review
      ? undefined
      : (rules.conflict === "client" ? prior : undefined) ||
        byAd ||
        prior ||
        available[0];
    if (chosen) chosen.workload++;
    const owner = chosen?.id ?? "owner";
    const client = conflict
      ? null
      : (existing?.id ??
        "client:" +
          tokenHash(company ? "agency:" + l.agency : email || number));
    const source =
      ad?.platform ||
      (l.campaign
        ? parts[0]
        : l.source === "agency"
          ? "Кабинет агентства"
          : l.source === "chat"
            ? "Чат сайта"
            : "Сайт");
    const profile = {
      name,
      lookup: name.toLowerCase(),
      email,
      phone,
      channel: email ? "Email" : "Телефон",
      segment: company ? "Турагентство" : "B2C",
      company: company?.name ?? "",
      unp: company?.unp ?? "",
      agencyId: l.agency,
      source,
      notes: "",
      preferences: "",
      communications: [],
    };
    const deal = {
      product,
      reference: l.reference,
      siteKind: l.service,
      customer: name,
      contact: l.contact,
      review: review || !chosen,
      ad: ad?.id ?? "",
      campaign: l.campaign,
      entryChannel: l.source,
      creative: ad?.creative || "",
      format: ad?.format || "",
      touches: touches.length
        ? touches
        : [
            {
              at: l.created,
              campaign: l.campaign || source,
              click: "",
              qr: "",
            },
          ],
      confirmedSources: touches
        .map(
          (v) =>
            ads.find((a) => v.campaign.split(" / ").includes("ad=" + a.id))
              ?.platform,
        )
        .filter(Boolean),

      promo: l.promo,
      source,
      dialog: l.dialog,
      destination: l.destination || l.subject,
      departure: "",
      start: l.departure,
      end: "",
      nights: l.nights,
      adults: l.adults,
      children: l.children,
      ages: "",
      flexibility: "",
      budget: l.amount,
      currency: "BYN",
      category: "",
      meal: "",
      flight: "",
      wishes: [l.subject, l.details].filter(Boolean).join(" · "),
      nextStep: "Связаться с клиентом",
      nextContact: "",
      status: "Новая заявка",
      reason: "",
    };
    const id = "web:" + l.reference;
    const statements = [];
    if (!existing && client)
      statements.push(
        d
          .prepare(
            "INSERT INTO records(id,kind,owner,phone,email,unp,data,token,created) VALUES (?,'client',?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING",
          )
          .bind(
            client,
            owner,
            number || null,
            email || null,
            company?.unp || null,
            JSON.stringify(profile),
            id,
            l.created,
          ),
      );
    statements.push(
      d
        .prepare(
          "INSERT OR IGNORE INTO records(id,kind,owner,client,data,token,created) VALUES (?,'deal',?,?,?,?,?)",
        )
        .bind(id, owner, client, JSON.stringify(deal), id, l.created),
      d
        .prepare(
          "INSERT OR IGNORE INTO audit(id,record,owner,actor,action,details,date) VALUES (?,?,?,'Сайт','Получено с сайта',?,?)",
        )
        .bind(id, id, owner, l.reference + " · " + product, l.created),
    );
    await d.batch(statements);
  }
}
export async function receive(ref: string, input?: unknown) {
  let touches: z.infer<typeof trail> = [];
  try {
    if (
      input &&
      typeof input === "object" &&
      "touches" in input &&
      typeof input.touches === "string"
    )
      touches = trail.parse(JSON.parse(input.touches));
  } catch {
    /* Unusable tags never block intake. */
  }
  try {
    await syncIntake(ref, touches);
  } catch {
    console.error("CRM sync pending", ref);
  }
}
export async function webDetails(
  rows: { id: string; data: { reference?: string }; web?: unknown }[],
) {
  const linked = rows.filter((r) => r.id.startsWith("web:"));
  for (let i = 0; i < linked.length; i += 40) {
    const group = linked.slice(i, i + 40),
      ids = group.map((r) => r.id.slice(4)),
      list = ids.map(() => "?").join(",");
    const found = await db()
      .prepare(
        "SELECT reference,status,'request' type,NULL payment,total_byn amount,discount,promo,NULL document FROM tour_requests WHERE reference IN (" +
          list +
          ") UNION ALL SELECT reference,status,'booking',payment,price,discount,promo,document_state FROM stage_reservations WHERE reference IN (" +
          list +
          ")",
      )
      .bind(...ids, ...ids)
      .all<{ reference: string }>();
    for (const item of group)
      item.web = found.results.find((v) => v.reference === item.data.reference);
  }
}
