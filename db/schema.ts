import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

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
  source: text("source").notNull().default("site"),
  campaign: text("campaign").notNull().default(""),
  dialog: text("dialog").notNull().default(""),
  service: text("service").notNull().default("tour"),
  details: text("details").notNull().default(""),
  scope: text("scope").notNull().default("sample"),
  agencyId: text("agency_id"),
  promo: text("promo"),
  discount: integer("discount").notNull().default(0),
  status: text("status", { enum: ["received", "in_progress", "closed"] }).notNull().default("received"),
}, (table) => [index("tour_requests_scope_created").on(table.scope, table.createdAt)]);

export const agencies = sqliteTable("stage_agencies", {
  id: text("id").primaryKey(),
  owner: text("owner").notNull(),
  name: text("name").notNull(),
  commission: integer("commission").notNull().default(5),
  unp: text("unp").notNull(),
  email: text("email").notNull(),
  phone: text("phone").notNull(),
  contactName: text("contact_name").notNull(),
  status: text("status", { enum: ["pending", "approved", "declined"] }).notNull(),
  document: text("document"),
  createdAt: text("created_at").notNull(),
}, (table) => [uniqueIndex("stage_agencies_owner_unp").on(table.owner, table.unp)]);

export const reservations = sqliteTable("stage_reservations", {
  reference: text("reference").primaryKey(),
  token: text("token").notNull().unique(),
  idempotencyKey: text("idempotency_key").notNull().unique(),
  fingerprint: text("fingerprint").notNull(),
  scope: text("scope").notNull(),
  agencyId: text("agency_id"),
  kind: text("kind", { enum: ["excursion", "flight", "tour", "bus"] }).notNull(),
  offer: text("offer").notNull(),
  name: text("name").notNull(),
  route: text("route").notNull(),
  departure: text("departure").notNull(),
  fare: text("fare").notNull(),
  returnDate: text("return_date"),
  participants: integer("participants").notNull(),
  travelers: text("travelers").notNull(),
  contact: text("contact").notNull(),
  commission: integer("commission").notNull().default(5),
  source: text("source").notNull().default("site"),
  campaign: text("campaign").notNull().default(""),
  originalPrice: integer("original_price").notNull(),
  price: integer("price").notNull(),
  promo: text("promo"),
  discount: integer("discount").notNull().default(0),
  documentState: text("document_state",{enum:["waiting","issued","withdrawn"]}).notNull().default("waiting"),
  changeNote: text("change_note").notNull().default(""),
  pendingPrice: integer("pending_price"),
  dueAt: text("due_at"),
  status: text("status", { enum: ["pending", "price_changed", "confirmed", "rejected", "cancelled"] }).notNull(),
  payment: text("payment", { enum: ["none", "unpaid", "processing", "declined", "paid", "refund_requested", "refunded"] }).notNull(),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
}, (table) => [index("stage_reservations_agency").on(table.agencyId), index("stage_reservations_capacity").on(table.kind, table.offer, table.departure, table.status)]);

export const settings = sqliteTable("stage_settings", {
  key: text("key").primaryKey(),
  scope: text("scope").notNull(),
  value: text("value").notNull(),
  updatedAt: text("updated_at").notNull(),
}, (table) => [index("stage_settings_scope").on(table.scope)]);

export const auditEvents = sqliteTable("stage_audit_events", {
  id: text("id").primaryKey(),
  scope: text("scope").notNull(),
  entity: text("entity").notNull(),
  event: text("event").notNull(),
  createdAt: text("created_at").notNull(),
}, (table) => [index("stage_audit_events_scope").on(table.scope, table.createdAt)]);

export const selections = sqliteTable("stage_selections", {
  id: text("id").primaryKey(),
  agencyId: text("agency_id").notNull(),
  title: text("title").notNull(),
  offers: text("offers").notNull(),
  createdAt: text("created_at").notNull(),
});

export const agencyMembers = sqliteTable("stage_agency_members", {
  id: text("id").primaryKey(),
  agencyId: text("agency_id").notNull(),
  email: text("email").notNull(),
  accountId: text("account_id"),
  role: text("role", { enum: ["agent", "viewer"] }).notNull(),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
});

export const siteAccounts = sqliteTable("site_accounts", {
  id: text("id").primaryKey(),
  email: text("email").notNull().unique(),
  password: text("password").notNull(),
  createdAt: text("created_at").notNull(),
});

export const siteSessions = sqliteTable("site_sessions", {
  tokenHash: text("token_hash").primaryKey(),
  accountId: text("account_id").notNull(),
  role: text("role", { enum: ["admin", "agent"] }).notNull(),
  expiresAt: integer("expires_at").notNull(),
}, (table) => [index("site_sessions_expiry").on(table.expiresAt)]);

export const siteLoginLimits = sqliteTable("site_login_limits", {
  key: text("key").primaryKey(),
  hits: integer("hits").notNull(),
  until: integer("until").notNull(),
}, (table) => [index("site_login_limits_expiry").on(table.until)]);

export const agencyInvitations = sqliteTable("site_agency_invitations", {
  memberId: text("member_id").primaryKey().references(() => agencyMembers.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: integer("expires_at").notNull(),
});

export const staffAccounts = sqliteTable("staff_accounts", {
  id:text("id").primaryKey(),
  email:text("email").notNull().unique(),
  password:text("password").notNull(),
  role:text("role",{enum:["editor","analyst"]}).notNull(),
  active:integer("active",{mode:"boolean"}).notNull().default(true),
  totp:text("totp").notNull(),
});

export const revisions = sqliteTable("content_revisions", {
  id:text("id").primaryKey(),
  section:text("section").notNull(),
  author:text("author").notNull(),
  before:text("before").notNull(),
  after:text("after").notNull(),
  createdAt:text("created_at").notNull(),
});

export const inbox = sqliteTable("channel_messages", {
  id:text("id").primaryKey(),
  channel:text("channel").notNull(),
  conversation:text("conversation").notNull(),
  body:text("body").notNull(),
  state:text("state").notNull().default("new"),
  createdAt:text("created_at").notNull(),
},t => [index("conversation_history").on(t.conversation,t.createdAt)]);

export const notifications = sqliteTable("notification_jobs", {
  id:text("id").primaryKey(),
  channel:text("channel").notNull(),
  message:text("message").notNull(),
  state:text("state").notNull().default("pending"),
  attempts:integer("attempts").notNull().default(0),
  nextAt:integer("next_at").notNull().default(0),
});
