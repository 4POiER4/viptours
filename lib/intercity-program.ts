import { eq, lt } from "drizzle-orm";
import { getDb } from "@/db";
import { settings } from "@/db/schema";
import type { FlightSearch } from "./flight-quotes";
import { fingerprint } from "./stage-store";
import { isDate } from "./tours";

export const intercityProgramUrl = "https://intercity.by/avia/flight_program/";
export const programOfferPrefix = "intercity-";
const cacheKey = "intercity:flight-program:v4";
const hour = 60 * 60 * 1000;

type Program = { id: string; from: string; to: string; country: string; carrier: string; period: string; starts?: string; ends?: string };
type ProgramSnapshot = { fetchedAt: string; programs: Program[] };

function normalized(value: string) {
  return value.toLowerCase().replaceAll("ё", "е").trim();
}

const emirates = new Set(["оаэ", "о.а.э.", "объединенные арабские эмираты", "эмираты", "uae"]);

function normalizedCountry(value: string) {
  const country = normalized(value);
  return emirates.has(country) ? "оаэ" : country;
}

function clean(value: string) {
  return value.replace(/&nbsp;|&#160;/g, " ").replace(/\s+/gu, " ").trim();
}

function publishedDate(parts: RegExpMatchArray) {
  const date = `${parts[3]}-${parts[2]}-${parts[1]}`;
  return isDate(date) ? date : undefined;
}

async function extractFlightProgram(response: Response) {
  const tables: string[][][] = [];
  let table: string[][] | undefined;
  let row: string[] | undefined;
  let cell = "";
  const tableCell: HTMLRewriterElementContentHandlers = {
    element(element) {
      cell = "";
      element.onEndTag(() => { row?.push(clean(cell)); });
    },
    text(chunk) { cell += chunk.text; },
  };
  const rewriter = new HTMLRewriter()
    .on("table", { element(element) { table = []; element.onEndTag(() => { if (table) tables.push(table); table = undefined; }); } })
    .on("table tr", { element(element) { row = []; element.onEndTag(() => { if (row?.length) table?.push(row); row = undefined; }); } })
    .on("table tr th", tableCell)
    .on("table tr td", tableCell)
    .on("table tr td br", { element() { cell += " "; } });
  await rewriter.transform(response).arrayBuffer();

  const result = tables.find((cells) => cells.some((header) => {
    const text = normalized(header.join(" "));
    return text.includes("город прилета") && text.includes("город вылета") && text.includes("авиакомпания");
  }));
  const programs = new Map<string, Program>();
  let country = "";
  for (const columns of result?.slice(1) ?? []) {
    if (columns.length < 4 || columns.length > 5) continue;
    // The source combines the first column with rowspan when a country has several destinations.
    if (columns.length === 5) country = columns[0];
    const [destination, from, schedule, carrier] = columns.slice(-4);
    const to = normalized(destination).includes("санья") ? "Санья" : destination.replace(/^о\.\s*/iu, "");
    if (!country || !from || !to || !carrier || !schedule || [country, from, to, carrier, schedule].some((item) => item.length > 100)) continue;
    const key = await fingerprint([from, to, carrier].map(normalized));
    const id = `${programOfferPrefix}${key.slice(0, 20)}`;
    const dates = [...schedule.matchAll(/\b(\d{2})\.(\d{2})\.(20\d{2})\b/g)];
    const starts = dates[0] ? publishedDate(dates[0]) : undefined;
    const ends = dates[1] ? publishedDate(dates[1]) : schedule === dates[0]?.[0] ? starts : undefined;
    const period = schedule.replace(/круглогодично/iu, "круглый год");
    programs.set(id, { id, from, to, country, carrier, period, starts, ends });
  }
  return [...programs.values()];
}

export async function intercityFlightProgram(): Promise<ProgramSnapshot | null> {
  const db = getDb();
  const now = new Date();
  const recentAttempt = new Date(now.getTime() - hour / 2).toISOString();
  // The result page and its linked form can be served by different edge instances.
  const reader = db.$client.withSession("first-primary");
  const row = await reader.prepare("SELECT value, updated_at AS updatedAt FROM stage_settings WHERE key = ?")
    .bind(cacheKey).first<{ value: string; updatedAt: string }>();
  const stored = row?.value ? JSON.parse(row.value) as ProgramSnapshot : null;
  const age = stored ? now.getTime() - Date.parse(stored.fetchedAt) : Infinity;
  if (stored && age < 12 * hour) return stored;
  const fallback = stored && age < 168 * hour ? stored : null;
  if (row && row.updatedAt > recentAttempt) return fallback;

  const updatedAt = now.toISOString();
  const claimed = await db.insert(settings).values({ key: cacheKey, scope: cacheKey, value: "", updatedAt })
    .onConflictDoUpdate({ target: settings.key, set: { updatedAt }, setWhere: lt(settings.updatedAt, recentAttempt) })
    .returning({ key: settings.key });
  if (!claimed.length) return fallback;

  try {
    const response = await fetch(intercityProgramUrl, { signal: AbortSignal.timeout(4500), redirect: "manual" });
    if (!response.ok || !response.headers.get("content-type")?.includes("text/html")) {
      console.warn("Flight program source returned an unexpected response", response.status);
      return fallback;
    }
    const programs = await extractFlightProgram(response);
    if (!programs.length) {
      console.warn("Flight program table or routes not found");
      return fallback;
    }
    const snapshot = { fetchedAt: updatedAt, programs };
    await db.update(settings).set({ value: JSON.stringify(snapshot) }).where(eq(settings.key, cacheKey));
    return snapshot;
  } catch (error) {
    console.warn("Flight program update unavailable", error instanceof Error ? error.message : "unknown");
    return fallback;
  }
}

export function matchingFlightPrograms(snapshot: ProgramSnapshot | null, search: FlightSearch) {
  const destination = normalized(search.to);
  const countryDestination = normalizedCountry(search.to);
  return (snapshot?.programs ?? []).filter(({ from, to, country, starts, ends }) => normalized(from) === normalized(search.from)
    && (normalized(to) === destination || normalizedCountry(country) === countryDestination || (normalized(to) === "санья" && destination === "хайнань"))
    && (!starts || starts <= search.date) && (!ends || search.date <= ends));
}
