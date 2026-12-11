-- Multi-boutiques, lot 2 : un même employé peut travailler dans plusieurs boutiques du
-- même propriétaire. L'unicité passe de « un employé » à « un employé par boutique ».
-- Aucune donnée n'est modifiée : seules les règles d'index changent.
DROP INDEX IF EXISTS shop_members_user_idx;
--> statement-breakpoint
CREATE UNIQUE INDEX shop_members_shop_user_idx ON shop_members(shop_owner_id, user_id);
--> statement-breakpoint
CREATE INDEX shop_members_user_idx ON shop_members(user_id);
