import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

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
