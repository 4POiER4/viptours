import { and, eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { settings } from "@/db/schema";
import { defaultAgencyContent, type AgencyContent } from "./agency-content";
import { catalogScope, type SiteUser } from "./site-auth";
import { StageError } from "./stage-error";

export async function readAgencyContent() {
  const row = await getDb().query.settings.findFirst({
    where: eq(settings.key, `agency-content:${catalogScope}`),
  });
  if (!row) return { content: defaultAgencyContent, revision: "" };
  const { revision, content } = JSON.parse(row.value) as { revision: string; content: AgencyContent };
  return { content, revision };
}

export async function saveAgencyContent(user: SiteUser, content: AgencyContent, revision: string) {
  if (user.role !== "admin") throw new StageError("Редактирование доступно администратору сайта.", 403);
  const scope = catalogScope;
  const key = `agency-content:${scope}`;
  const nextRevision = crypto.randomUUID();
  const updatedAt = new Date().toISOString();
  const value = JSON.stringify({ revision: nextRevision, content });
  const db = getDb();

  const rows = revision
    ? await db.update(settings).set({ value, updatedAt })
      .where(and(eq(settings.key, key), eq(settings.scope, scope),
        sql`json_extract(${settings.value}, '$.revision') = ${revision}`)).returning({ key: settings.key })
    : await db.insert(settings).values({ key, scope, value, updatedAt })
      .onConflictDoNothing({ target: settings.key }).returning({ key: settings.key });
  if (!rows.length) throw new StageError("Страница изменилась в другой вкладке. Скопируйте свои правки и обновите редактор.", 409);
  return nextRevision;
}
