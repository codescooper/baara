CREATE TABLE `shop_members` (
	`id` text PRIMARY KEY NOT NULL,
	`shop_owner_id` text NOT NULL,
	`user_id` text NOT NULL,
	`role` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`created_by` text NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `shop_members_user_idx` ON `shop_members` (`user_id`);--> statement-breakpoint
CREATE INDEX `shop_members_owner_status_idx` ON `shop_members` (`shop_owner_id`,`status`);