-- Assistant du commerçant (MCP) : un assistant IA se connecte à une boutique avec l'accord
-- de la personne (OAuth 2.1, PKCE). Trois tables ajoutées, aucune donnée existante n'est
-- modifiée. Les codes et les jetons ne sont jamais stockés en clair, seulement leur empreinte.
CREATE TABLE oauth_clients (
  client_id TEXT PRIMARY KEY,
  client_name TEXT NOT NULL,
  redirect_uris_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE oauth_auth_codes (
  code_hash TEXT PRIMARY KEY,
  client_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  shop_id TEXT NOT NULL,
  scope TEXT NOT NULL,
  redirect_uri TEXT NOT NULL,
  code_challenge TEXT NOT NULL,
  resource TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used_at TEXT
);
--> statement-breakpoint
CREATE TABLE assistant_connections (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  shop_id TEXT NOT NULL,
  client_id TEXT NOT NULL,
  client_name TEXT NOT NULL,
  scope TEXT NOT NULL,
  access_hash TEXT NOT NULL,
  access_expires_at TEXT NOT NULL,
  refresh_hash TEXT NOT NULL,
  previous_refresh_hash TEXT,
  refresh_expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  last_used_at TEXT,
  revoked_at TEXT
);
--> statement-breakpoint
CREATE UNIQUE INDEX assistant_connections_access_idx ON assistant_connections(access_hash);
--> statement-breakpoint
CREATE UNIQUE INDEX assistant_connections_refresh_idx ON assistant_connections(refresh_hash);
--> statement-breakpoint
CREATE INDEX assistant_connections_user_idx ON assistant_connections(user_id);
--> statement-breakpoint
CREATE INDEX assistant_connections_shop_idx ON assistant_connections(shop_id);
