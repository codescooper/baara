import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const localUsers = sqliteTable("local_users", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  passwordHash: text("password_hash").notNull(),
  passwordSalt: text("password_salt").notNull(),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, table => [uniqueIndex("local_users_email_idx").on(table.email)]);

export const localSessions = sqliteTable("local_sessions", {
  tokenHash: text("token_hash").primaryKey(),
  userId: text("user_id").notNull(),
  expiresAt: text("expires_at").notNull(),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, table => [index("local_sessions_user_expires_idx").on(table.userId, table.expiresAt)]);

export const userSnapshots = sqliteTable("user_snapshots", {
  ownerId: text("owner_id").primaryKey(),
  ownerEmail: text("owner_email").notNull(),
  payload: text("payload").notNull(),
  updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});

export const transactionEvents = sqliteTable("transaction_events", {
  id: integer("id").primaryKey({ autoIncrement: true }), ownerId: text("owner_id").notNull(), ownerEmail: text("owner_email").notNull(),
  eventType: text("event_type").notNull(), label: text("label").notNull(), amount: integer("amount").notNull().default(0),
  reference: text("reference").notNull().unique(), metadata: text("metadata").notNull().default("{}"), createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, table => [index("transaction_events_owner_created_idx").on(table.ownerId, table.createdAt)]);

export const pilotFeedback = sqliteTable("pilot_feedback", {
  id: integer("id").primaryKey({ autoIncrement: true }), ownerId: text("owner_id").notNull(), ownerEmail: text("owner_email").notNull(),
  category: text("category").notNull(), message: text("message").notNull(), status: text("status").notNull().default("new"), createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, table => [index("pilot_feedback_owner_created_idx").on(table.ownerId, table.createdAt)]);
