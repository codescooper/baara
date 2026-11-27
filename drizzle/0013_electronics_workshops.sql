CREATE TABLE bej_repairs (
  owner TEXT NOT NULL,
  id TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  rev INTEGER NOT NULL,
  payload TEXT NOT NULL,
  updated TEXT NOT NULL,
  PRIMARY KEY(owner,id)
);
--> statement-breakpoint
CREATE INDEX bej_repairs_owner_update ON bej_repairs(owner,updated DESC);
