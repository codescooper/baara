CREATE TABLE `password_reset_codes` (
	`code_hash` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`created_by` text NOT NULL,
	`expires_at` text NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`used_at` text
);
--> statement-breakpoint
CREATE INDEX `password_reset_codes_email_idx` ON `password_reset_codes` (`email`,`expires_at`);