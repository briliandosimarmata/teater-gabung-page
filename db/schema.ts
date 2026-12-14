import { sql } from 'drizzle-orm';
import { bigint, char, check, index, int, longtext, mysqlTable, text, uniqueIndex, varchar } from 'drizzle-orm/mysql-core';

const timestamp = (name: string) => varchar(name, {length:40}).notNull();
const milliseconds = (name: string) => bigint(name,{mode:'number',unsigned:true}).notNull();
const uuid = (name: string) => varchar(name,{length:36});

export const settings = mysqlTable('settings', {
  id: varchar('id',{length:200}).primaryKey(), data: longtext('data').notNull(),
  version: int('version',{unsigned:true}).notNull().default(1), updatedAt: timestamp('updated_at'),
});
export const entries = mysqlTable('entries', {
  id: varchar('id',{length:200}).primaryKey(), collection: varchar('collection',{length:20}).notNull(),
  slug: varchar('slug',{length:200}), data: longtext('data').notNull(),
  status: varchar('status',{length:16}).notNull().default('draft'), sortOrder: int('sort_order').notNull().default(0),
  version: int('version',{unsigned:true}).notNull().default(1), updatedAt: timestamp('updated_at'),
}, t => [uniqueIndex('entry_slug_unique').on(t.collection,t.slug),index('entries_list').on(t.collection,t.status,t.sortOrder,t.updatedAt)]);
export const media = mysqlTable('media', {
  id: varchar('id',{length:90}).primaryKey(), name: varchar('name',{length:200}).notNull(),
  mime: varchar('mime',{length:40}).notNull(), size: int('size',{unsigned:true}).notNull(), createdAt: timestamp('created_at'),
});
export const appMeta = mysqlTable('app_meta', {
  key: varchar('key',{length:100}).primaryKey(), value: varchar('value',{length:255}).notNull(),
});
export const admins = mysqlTable('admins', {
  id: uuid('id').primaryKey(), login: varchar('login',{length:200}).notNull().unique(),
  passwordHash: varchar('password_hash',{length:255}).notNull(), createdAt: timestamp('created_at'),
});
export const sessions = mysqlTable('sessions', {
  tokenHash: char('token_hash',{length:64}).primaryKey(),
  adminId: uuid('admin_id').notNull().references(() => admins.id,{onDelete:'cascade'}),
  expiresAt: milliseconds('expires_at'), createdAt: milliseconds('created_at'),
}, t => [index('sessions_expiry').on(t.expiresAt)]);
export const loginLimits = mysqlTable('login_limits', {
  key: varchar('key',{length:80}).primaryKey(), attempts: int('attempts',{unsigned:true}).notNull(), resetAt: milliseconds('reset_at'),
}, t => [index('login_limits_expiry').on(t.resetAt)]);
export const siteTransfers = mysqlTable('site_transfers', {
  id: uuid('id').primaryKey(), adminId: uuid('admin_id').notNull().references(() => admins.id,{onDelete:'cascade'}),
  kind: varchar('kind',{length:12}).notNull(), status: varchar('status',{length:20}).notNull(),
  message: varchar('message',{length:400}).notNull(), summary: text('summary'),
  expectedRevision: char('expected_revision',{length:64}), safetyId: uuid('safety_id'), activeSlot: int('active_slot'),
  createdAt: timestamp('created_at'), expiresAt: milliseconds('expires_at'),
}, t => [
  check('site_transfers_kind',sql`${t.kind} in ('backup','restore')`),
  check('site_transfers_active_slot',sql`${t.activeSlot}=1 or ${t.activeSlot} is null`),
  uniqueIndex('site_transfers_one_active').on(t.activeSlot), index('site_transfers_owner').on(t.adminId,t.createdAt),
]);
