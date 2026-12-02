CREATE TABLE shop_sales (
  owner_id TEXT NOT NULL,
  sale_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  cancelled INTEGER NOT NULL DEFAULT 0 CHECK (cancelled IN (0, 1)),
  payload TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (owner_id, sale_id)
);
--> statement-breakpoint
CREATE INDEX shop_sales_owner_created_idx ON shop_sales(owner_id, created_at, sale_id);
--> statement-breakpoint
INSERT OR IGNORE INTO shop_sales(owner_id, sale_id, created_at, cancelled, payload)
SELECT s.owner_id,
       json_extract(j.value, '$.id'),
       COALESCE(json_extract(j.value, '$.createdAt'), s.updated_at),
       CASE WHEN json_extract(j.value, '$.cancelled') = 1 THEN 1 ELSE 0 END,
       j.value
FROM user_snapshots s, json_each(s.payload, '$.sales') j
WHERE json_valid(s.payload) AND json_type(j.value, '$.id') = 'text';
