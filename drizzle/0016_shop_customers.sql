CREATE TABLE shop_customers (
  owner_id TEXT NOT NULL,
  id TEXT NOT NULL,
  name TEXT NOT NULL,
  contact TEXT,
  status TEXT NOT NULL CHECK(status IN ('anonymous','identified','verified')),
  verified_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(owner_id,id),
  CHECK ((id='guest')=(status='anonymous')),
  CHECK ((verified_at IS NOT NULL)=(status='verified'))
);
CREATE UNIQUE INDEX shop_customer_contact ON shop_customers(owner_id,contact) WHERE contact IS NOT NULL;
CREATE TABLE customer_activity (
  owner_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('sale','repair')),
  record_id TEXT NOT NULL,
  customer_id TEXT NOT NULL DEFAULT 'guest',
  proof_hash TEXT UNIQUE,
  proof_expires_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(owner_id,kind,record_id),
  FOREIGN KEY(owner_id,customer_id) REFERENCES shop_customers(owner_id,id)
);
CREATE INDEX customer_activity_customer ON customer_activity(owner_id,customer_id,kind);
CREATE TABLE customer_activity_audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  action TEXT NOT NULL,
  record_id TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  reason TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT OR IGNORE INTO shop_customers(owner_id,id,name,status)
SELECT owner_id,'guest','Client de passage','anonymous' FROM receipt_qr_catalog
UNION SELECT owner,'guest','Client de passage','anonymous' FROM bej_repairs;
INSERT OR IGNORE INTO customer_activity(owner_id,kind,record_id,created_at)
SELECT owner_id,'sale',qr_token,created_at FROM receipt_qr_catalog
UNION ALL SELECT owner,'repair',id,updated FROM bej_repairs;
CREATE TRIGGER customer_link_receipt AFTER INSERT ON receipt_qr_catalog BEGIN
  INSERT OR IGNORE INTO shop_customers(owner_id,id,name,status) VALUES(NEW.owner_id,'guest','Client de passage','anonymous');
  INSERT OR IGNORE INTO customer_activity(owner_id,kind,record_id) VALUES(NEW.owner_id,'sale',NEW.qr_token);
END;
CREATE TRIGGER customer_link_repair AFTER INSERT ON bej_repairs BEGIN
  INSERT OR IGNORE INTO shop_customers(owner_id,id,name,status) VALUES(NEW.owner,'guest','Client de passage','anonymous');
  INSERT OR IGNORE INTO customer_activity(owner_id,kind,record_id) VALUES(NEW.owner,'repair',NEW.id);
END;

CREATE TABLE customer_accounts (
  owner_id TEXT NOT NULL,
  customer_id TEXT PRIMARY KEY NOT NULL,
  pass_hash TEXT,
  salt TEXT,
  activation_hash TEXT UNIQUE,
  activation_expires_at TEXT,
  UNIQUE(owner_id,customer_id),
  FOREIGN KEY(owner_id,customer_id) REFERENCES shop_customers(owner_id,id)
);
CREATE TABLE customer_sessions (
  token_hash TEXT PRIMARY KEY NOT NULL,
  owner_id TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  FOREIGN KEY(owner_id,customer_id) REFERENCES customer_accounts(owner_id,customer_id)
);
CREATE INDEX customer_account_sessions ON customer_sessions(owner_id,customer_id);
