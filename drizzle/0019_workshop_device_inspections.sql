CREATE TABLE workshop_device_links (
  owner TEXT NOT NULL,
  repair_id TEXT NOT NULL,
  device_ref TEXT NOT NULL,
  linked_at TEXT NOT NULL,
  PRIMARY KEY (owner, repair_id),
  FOREIGN KEY (owner, repair_id) REFERENCES bej_repairs(owner, id)
);
--> statement-breakpoint
CREATE INDEX workshop_device_links_ref ON workshop_device_links(owner, device_ref, linked_at);
--> statement-breakpoint
CREATE TABLE workshop_device_inspections (
  owner TEXT NOT NULL,
  repair_id TEXT NOT NULL,
  phase TEXT NOT NULL CHECK (phase IN ('reception', 'restitution')),
  cycle INTEGER NOT NULL CHECK (cycle >= 0),
  revision INTEGER NOT NULL CHECK (revision > 0),
  payload TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  validated_at TEXT,
  validated_by TEXT,
  validator_label TEXT,
  PRIMARY KEY (owner, repair_id, phase, cycle),
  FOREIGN KEY (owner, repair_id) REFERENCES workshop_device_links(owner, repair_id),
  CHECK ((validated_at IS NULL) = (validated_by IS NULL))
);
