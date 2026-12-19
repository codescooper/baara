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

export const oauthAccounts = sqliteTable("oauth_accounts", {
  provider: text("provider").notNull(),
  providerSubject: text("provider_subject").notNull(),
  userId: text("user_id").notNull(),
  email: text("email").notNull(),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, table => [
  uniqueIndex("oauth_accounts_provider_subject_idx").on(table.provider, table.providerSubject),
  uniqueIndex("oauth_accounts_provider_user_idx").on(table.provider, table.userId),
  index("oauth_accounts_user_idx").on(table.userId),
]);

export const oauthLoginStates = sqliteTable("oauth_login_states", {
  stateHash: text("state_hash").primaryKey(),
  codeVerifier: text("code_verifier").notNull(),
  nonce: text("nonce").notNull(),
  returnTo: text("return_to").notNull(),
  mode: text("mode").notNull(),
  inviteCodeHash: text("invite_code_hash"),
  expiresAt: text("expires_at").notNull(),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, table => [index("oauth_login_states_expires_idx").on(table.expiresAt)]);

export const authRateLimits = sqliteTable("auth_rate_limits", {
  keyHash: text("key_hash").primaryKey(),
  failures: integer("failures").notNull().default(0),
  windowStartedAt: text("window_started_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});

export const passwordResetCodes = sqliteTable("password_reset_codes", {
  codeHash: text("code_hash").primaryKey(),
  email: text("email").notNull(),
  createdBy: text("created_by").notNull(),
  expiresAt: text("expires_at").notNull(),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  usedAt: text("used_at"),
}, table => [index("password_reset_codes_email_idx").on(table.email, table.expiresAt)]);

export const shopMembers = sqliteTable("shop_members", {
  id: text("id").primaryKey(),
  shopOwnerId: text("shop_owner_id").notNull(),
  userId: text("user_id").notNull(),
  role: text("role").notNull(),
  status: text("status").notNull().default("active"),
  permissionsJson: text("permissions_json"),
  createdBy: text("created_by").notNull(),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, table => [
  uniqueIndex("shop_members_shop_user_idx").on(table.shopOwnerId, table.userId),
  index("shop_members_user_idx").on(table.userId),
  index("shop_members_owner_status_idx").on(table.shopOwnerId, table.status),
]);

export const accessGrants = sqliteTable("access_grants", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull(),
  memberId: text("member_id").notNull(),
  permissionKey: text("permission_key").notNull(),
  effect: text("effect").notNull(),
  startsAt: text("starts_at").notNull(),
  endsAt: text("ends_at").notNull(),
  reason: text("reason").notNull(),
  createdBy: text("created_by").notNull(),
  revokedBy: text("revoked_by"),
  revokedAt: text("revoked_at"),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, table => [
  index("access_grants_member_window_idx").on(table.memberId, table.startsAt, table.endsAt),
  index("access_grants_owner_created_idx").on(table.ownerId, table.createdAt),
]);

export const accessAuditEvents = sqliteTable("access_audit_events", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull(),
  memberId: text("member_id"),
  subjectUserId: text("subject_user_id"),
  actorUserId: text("actor_user_id").notNull(),
  actorEmail: text("actor_email").notNull(),
  action: text("action").notNull(),
  permissionKey: text("permission_key"),
  grantId: text("grant_id"),
  beforeJson: text("before_json").notNull().default("{}"),
  afterJson: text("after_json").notNull().default("{}"),
  reason: text("reason").notNull().default(""),
  metadata: text("metadata").notNull().default("{}"),
  previousHash: text("previous_hash").notNull().default(""),
  eventHash: text("event_hash").notNull(),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, table => [
  index("access_audit_owner_created_idx").on(table.ownerId, table.createdAt),
  index("access_audit_member_created_idx").on(table.memberId, table.createdAt),
]);

export const userSnapshots = sqliteTable("user_snapshots", {
  ownerId: text("owner_id").primaryKey(),
  ownerEmail: text("owner_email").notNull(),
  payload: text("payload").notNull(),
  updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});

/** Applied sync pushes, so a device whose answer was lost does not count its changes twice. */
export const syncPushes = sqliteTable("sync_pushes", {
  ownerId: text("owner_id").notNull(),
  pushId: text("push_id").notNull(),
  appliedAt: text("applied_at").notNull(),
}, table => [index("sync_pushes_owner_applied_idx").on(table.ownerId, table.appliedAt)]);

export const shops = sqliteTable("shops", {
  id: text("id").primaryKey(),
  ownerUserId: text("owner_user_id").notNull(),
  name: text("name").notNull(),
  createdAt: text("created_at").notNull(),
  archivedAt: text("archived_at"),
}, table => [index("shops_owner_idx").on(table.ownerUserId)]);

export const shopSales = sqliteTable("shop_sales", {
  ownerId: text("owner_id").notNull(), saleId: text("sale_id").notNull(), createdAt: text("created_at").notNull(),
  cancelled: integer("cancelled").notNull().default(0), payload: text("payload").notNull(),
  updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, table => [index("shop_sales_owner_created_idx").on(table.ownerId, table.createdAt, table.saleId)]);

export const transactionEvents = sqliteTable("transaction_events", {
  id: integer("id").primaryKey({ autoIncrement: true }), ownerId: text("owner_id").notNull(), ownerEmail: text("owner_email").notNull(),
  eventType: text("event_type").notNull(), label: text("label").notNull(), amount: integer("amount").notNull().default(0),
  reference: text("reference").notNull().unique(), metadata: text("metadata").notNull().default("{}"), createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  clientRef: text("client_ref"),
}, table => [index("transaction_events_owner_created_idx").on(table.ownerId, table.createdAt), uniqueIndex("transaction_events_owner_client_ref_idx").on(table.ownerId, table.clientRef).where(sql`client_ref IS NOT NULL`)]);

export const pilotFeedback = sqliteTable("pilot_feedback", {
  id: integer("id").primaryKey({ autoIncrement: true }), ownerId: text("owner_id").notNull(), ownerEmail: text("owner_email").notNull(),
  category: text("category").notNull(), message: text("message").notNull(), status: text("status").notNull().default("new"), response: text("response"), createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`), updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, table => [index("pilot_feedback_owner_created_idx").on(table.ownerId, table.createdAt)]);

export const betaInvites = sqliteTable("beta_invites", {
  codeHash: text("code_hash").primaryKey(),
  email: text("email").notNull(),
  createdBy: text("created_by").notNull(),
  usedBy: text("used_by"),
  expiresAt: text("expires_at").notNull(),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  usedAt: text("used_at"),
}, table => [index("beta_invites_email_idx").on(table.email)]);

export const productQrCatalog = sqliteTable("product_qr_catalog", {
  qrId: text("qr_id").primaryKey(),
  ownerId: text("owner_id").notNull(),
  productId: integer("product_id").notNull(),
  productName: text("product_name").notNull(),
  shopName: text("shop_name").notNull(),
  price: integer("price").notNull(),
  currency: text("currency").notNull(),
  unit: text("unit").notNull(),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  scanCount: integer("scan_count").notNull().default(0),
  lastScannedAt: text("last_scanned_at"),
  updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, table => [
  uniqueIndex("product_qr_catalog_owner_product_idx").on(table.ownerId, table.productId),
  index("product_qr_catalog_owner_idx").on(table.ownerId),
]);

export const receiptQrCatalog = sqliteTable("receipt_qr_catalog", {
  qrToken: text("qr_token").primaryKey(),
  ownerId: text("owner_id").notNull(),
  receiptId: text("receipt_id").notNull(),
  shopName: text("shop_name").notNull(),
  currency: text("currency").notNull(),
  total: integer("total").notNull(),
  paymentMethod: text("payment_method").notNull(),
  itemsJson: text("items_json").notNull(),
  cancelled: integer("cancelled", { mode: "boolean" }).notNull().default(false),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, table => [
  uniqueIndex("receipt_qr_catalog_owner_receipt_idx").on(table.ownerId, table.receiptId),
  index("receipt_qr_catalog_owner_idx").on(table.ownerId),
]);

export const shopShareLinks = sqliteTable("shop_share_links", {
  ownerId: text("owner_id").primaryKey(),
  token: text("token").notNull(),
  enabled: integer("enabled", { mode: "boolean" }).notNull().default(true),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, table => [uniqueIndex("shop_share_links_token_idx").on(table.token)]);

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

/** Applications allowed to ask for an assistant connection (OAuth dynamic registration). */
export const oauthClients = sqliteTable("oauth_clients", {
  clientId: text("client_id").primaryKey(),
  clientName: text("client_name").notNull(),
  redirectUrisJson: text("redirect_uris_json").notNull(),
  createdAt: text("created_at").notNull(),
});

/** One-time authorization codes (hash only), bound to a shop, a scope and a PKCE challenge. */
export const oauthAuthCodes = sqliteTable("oauth_auth_codes", {
  codeHash: text("code_hash").primaryKey(),
  clientId: text("client_id").notNull(),
  userId: text("user_id").notNull(),
  shopId: text("shop_id").notNull(),
  scope: text("scope").notNull(),
  redirectUri: text("redirect_uri").notNull(),
  codeChallenge: text("code_challenge").notNull(),
  resource: text("resource").notNull(),
  expiresAt: text("expires_at").notNull(),
  usedAt: text("used_at"),
});

/** An AI assistant connected to one shop on behalf of one account (MCP). Token hashes only. */
export const assistantConnections = sqliteTable("assistant_connections", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  shopId: text("shop_id").notNull(),
  clientId: text("client_id").notNull(),
  clientName: text("client_name").notNull(),
  scope: text("scope").notNull(),
  accessHash: text("access_hash").notNull(),
  accessExpiresAt: text("access_expires_at").notNull(),
  refreshHash: text("refresh_hash").notNull(),
  previousRefreshHash: text("previous_refresh_hash"),
  refreshExpiresAt: text("refresh_expires_at").notNull(),
  createdAt: text("created_at").notNull(),
  lastUsedAt: text("last_used_at"),
  revokedAt: text("revoked_at"),
}, table => [
  uniqueIndex("assistant_connections_access_idx").on(table.accessHash),
  uniqueIndex("assistant_connections_refresh_idx").on(table.refreshHash),
  index("assistant_connections_user_idx").on(table.userId),
  index("assistant_connections_shop_idx").on(table.shopId),
]);
