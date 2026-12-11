-- Envois de synchro appliqués (AUDIT P1-1) : un appareil dont la réponse s'est perdue
-- apprend que son envoi a bien été enregistré et repart de cet envoi pour fusionner,
-- au lieu de compter ses changements une seconde fois. Table ajoutée, rien n'est modifié.
CREATE TABLE sync_pushes (
  owner_id TEXT NOT NULL,
  push_id TEXT NOT NULL,
  applied_at TEXT NOT NULL,
  PRIMARY KEY (owner_id, push_id)
);
--> statement-breakpoint
CREATE INDEX sync_pushes_owner_applied_idx ON sync_pushes(owner_id, applied_at);
