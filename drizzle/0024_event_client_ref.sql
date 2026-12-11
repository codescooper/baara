-- Journal des événements (AUDIT P1-12) : chaque opération porte une référence créée sur
-- le téléphone, si bien qu'un envoi rejoué après une coupure n'écrit pas de doublon.
-- Colonne et index ajoutés ; les lignes existantes gardent une référence vide.
ALTER TABLE transaction_events ADD COLUMN client_ref TEXT;
--> statement-breakpoint
CREATE UNIQUE INDEX transaction_events_owner_client_ref_idx ON transaction_events(owner_id, client_ref) WHERE client_ref IS NOT NULL;
