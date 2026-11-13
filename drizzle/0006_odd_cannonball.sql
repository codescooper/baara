CREATE TABLE `beta_invites` (
	`code_hash` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`created_by` text NOT NULL,
	`used_by` text,
	`expires_at` text NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`used_at` text
);
--> statement-breakpoint
CREATE INDEX `beta_invites_email_idx` ON `beta_invites` (`email`);--> statement-breakpoint
CREATE TABLE `product_qr_catalog` (
	`qr_id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`product_id` integer NOT NULL,
	`product_name` text NOT NULL,
	`shop_name` text NOT NULL,
	`price` integer NOT NULL,
	`currency` text NOT NULL,
	`unit` text NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	`scan_count` integer DEFAULT 0 NOT NULL,
	`last_scanned_at` text,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `product_qr_catalog_owner_product_idx` ON `product_qr_catalog` (`owner_id`,`product_id`);--> statement-breakpoint
CREATE INDEX `product_qr_catalog_owner_idx` ON `product_qr_catalog` (`owner_id`);--> statement-breakpoint
CREATE TABLE `shop_share_links` (
	`owner_id` text PRIMARY KEY NOT NULL,
	`token` text NOT NULL,
	`enabled` integer DEFAULT true NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `shop_share_links_token_idx` ON `shop_share_links` (`token`);--> statement-breakpoint
ALTER TABLE `pilot_feedback` ADD `response` text;--> statement-breakpoint
ALTER TABLE `pilot_feedback` ADD `updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL;