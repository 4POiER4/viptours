import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const tourRequests = sqliteTable("tour_requests", {
  reference: text("reference").primaryKey(),
  statusToken: text("status_token").notNull().unique(),
  idempotencyKey: text("idempotency_key").notNull().unique(),
  fingerprint: text("fingerprint").notNull(),
  tourSlug: text("tour_slug").notNull(),
  tourName: text("tour_name").notNull(),
  destination: text("destination").notNull(),
  departure: text("departure").notNull(),
  nights: integer("nights").notNull(),
  adults: integer("adults").notNull(),
  children: integer("children").notNull(),
  totalByn: integer("total_byn").notNull(),
  name: text("name").notNull(),
  contact: text("contact").notNull(),
  createdAt: text("created_at").notNull(),
});
