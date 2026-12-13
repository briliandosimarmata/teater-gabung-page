import { sql } from "drizzle-orm";
import {
  sqliteTable,
  text,
  integer,
  uniqueIndex,
  index,
  customType,
} from "drizzle-orm/sqlite-core";
export const settings = sqliteTable("settings", {
  id: text("id").primaryKey(),
  data: text("data").notNull(),
  version: integer("version").notNull().default(1),
  updatedAt: text("updated_at").notNull(),
});
export const entries = sqliteTable(
  "entries",
  {
    id: text("id").primaryKey(),
    collection: text("collection").notNull(),
    slug: text("slug"),
    data: text("data").notNull(),
    status: text("status").notNull().default("draft"),
    sortOrder: integer("sort_order").notNull().default(0),
    version: integer("version").notNull().default(1),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [uniqueIndex("entry_slug_unique").on(t.collection, t.slug)],
);
export const media = sqliteTable("media", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  mime: text("mime").notNull(),
  size: integer("size").notNull(),
  createdAt: text("created_at").notNull(),
});
export const appMeta = sqliteTable("app_meta", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});
const loginText = customType<{ data: string }>({
  dataType: () => "text COLLATE NOCASE",
});
export const admins = sqliteTable("admins", {
  id: text("id").primaryKey(),
  login: loginText("login").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  createdAt: text("created_at").notNull(),
});
export const sessions = sqliteTable(
  "sessions",
  {
    tokenHash: text("token_hash").primaryKey(),
    adminId: text("admin_id")
      .notNull()
      .references(() => admins.id, { onDelete: "cascade" }),
    expiresAt: integer("expires_at").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [index("sessions_expiry").on(t.expiresAt)],
);
export const loginLimits = sqliteTable("login_limits", {
  key: text("key").primaryKey(),
  attempts: integer("attempts").notNull(),
  resetAt: integer("reset_at").notNull(),
});
export const siteTransfers = sqliteTable(
  "site_transfers",
  {
    id: text("id").primaryKey(),
    adminId: text("admin_id")
      .notNull()
      .references(() => admins.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    status: text("status").notNull(),
    message: text("message").notNull(),
    summary: text("summary"),
    expectedRevision: text("expected_revision"),
    safetyId: text("safety_id"),
    activeSlot: integer("active_slot"),
    createdAt: text("created_at").notNull(),
    expiresAt: integer("expires_at").notNull(),
  },
  (t) => [
    uniqueIndex("site_transfers_one_active")
      .on(t.activeSlot)
      .where(sql`${t.activeSlot}=1`),
    index("site_transfers_owner").on(t.adminId, t.createdAt),
  ],
);
