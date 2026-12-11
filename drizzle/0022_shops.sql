-- Plusieurs boutiques pour un même propriétaire (multi-boutiques, lot 1). La boutique
-- d'origine garde l'identifiant du compte : seules les boutiques supplémentaires sont
-- inscrites ici. Table ajoutée, rien n'est modifié.
CREATE TABLE shops (
  id TEXT PRIMARY KEY NOT NULL,
  owner_user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  created_at TEXT NOT NULL,
  archived_at TEXT
);
--> statement-breakpoint
CREATE INDEX shops_owner_idx ON shops(owner_user_id);
