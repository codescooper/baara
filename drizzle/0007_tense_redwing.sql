CREATE TABLE `receipt_qr_catalog` (
	`qr_token` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`receipt_id` text NOT NULL,
	`shop_name` text NOT NULL,
	`currency` text NOT NULL,
	`total` integer NOT NULL,
	`payment_method` text NOT NULL,
	`items_json` text NOT NULL,
	`cancelled` integer DEFAULT false NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `receipt_qr_catalog_owner_receipt_idx` ON `receipt_qr_catalog` (`owner_id`,`receipt_id`);--> statement-breakpoint
CREATE INDEX `receipt_qr_catalog_owner_idx` ON `receipt_qr_catalog` (`owner_id`);