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

export const authRateLimits = sqliteTable("auth_rate_limits", {
  keyHash: text("key_hash").primaryKey(),
  failures: integer("failures").notNull().default(0),
  windowStartedAt: text("window_started_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});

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

export const subscriptions = sqliteTable("subscriptions", {
  ownerId: text("owner_id").primaryKey(),
  plan: text("plan").notNull().default("boutique"),
  status: text("status").notNull().default("pending"),
  monthlyAmount: integer("monthly_amount").notNull().default(10000),
  currency: text("currency").notNull().default("XOF"),
  provider: text("provider").notNull().default("geniuspay"),
  currentPeriodEnd: text("current_period_end"),
  updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});

export const paymentTransactions = sqliteTable("payment_transactions", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull(),
  provider: text("provider").notNull().default("geniuspay"),
  providerReference: text("provider_reference"),
  purpose: text("purpose").notNull(),
  amount: integer("amount").notNull(),
  currency: text("currency").notNull().default("XOF"),
  status: text("status").notNull().default("pending"),
  checkoutUrl: text("checkout_url"),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, table => [
  index("payment_transactions_owner_created_idx").on(table.ownerId, table.createdAt),
  uniqueIndex("payment_transactions_provider_reference_idx").on(table.providerReference),
]);

export const paymentWebhookEvents = sqliteTable("payment_webhook_events", {
  deliveryId: text("delivery_id").primaryKey(),
  eventType: text("event_type").notNull(),
  providerReference: text("provider_reference"),
  receivedAt: text("received_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});
