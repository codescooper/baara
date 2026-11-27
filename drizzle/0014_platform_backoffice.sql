CREATE TABLE platform_suspensions (
  user_id TEXT PRIMARY KEY NOT NULL,
  reason TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE platform_support_cases (
  id TEXT PRIMARY KEY NOT NULL,
  owner_id TEXT NOT NULL,
  requested_by TEXT NOT NULL,
  before_name TEXT NOT NULL,
  after_name TEXT NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','declined','applied')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at TEXT
);
CREATE INDEX platform_support_owner ON platform_support_cases(owner_id, created_at);
CREATE TABLE platform_admin_audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_id TEXT NOT NULL,
  target_id TEXT NOT NULL,
  action TEXT NOT NULL,
  detail TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE beta_invites ADD COLUMN admin_ref TEXT;
ALTER TABLE beta_invites ADD COLUMN revoked_at TEXT;
UPDATE beta_invites SET admin_ref=lower(hex(randomblob(16))) WHERE admin_ref IS NULL;
CREATE UNIQUE INDEX beta_invites_admin_ref ON beta_invites(admin_ref);
