CREATE TABLE `transaction_events` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`owner_id` text NOT NULL,
	`owner_email` text NOT NULL,
	`event_type` text NOT NULL,
	`label` text NOT NULL,
	`amount` integer DEFAULT 0 NOT NULL,
	`reference` text NOT NULL,
	`metadata` text DEFAULT '{}' NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `transaction_events_reference_unique` ON `transaction_events` (`reference`);--> statement-breakpoint
CREATE INDEX `transaction_events_owner_created_idx` ON `transaction_events` (`owner_id`,`created_at`);