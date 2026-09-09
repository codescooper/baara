CREATE TABLE `payment_transactions` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`provider` text DEFAULT 'geniuspay' NOT NULL,
	`provider_reference` text,
	`purpose` text NOT NULL,
	`amount` integer NOT NULL,
	`currency` text DEFAULT 'XOF' NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`checkout_url` text,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE INDEX `payment_transactions_owner_created_idx` ON `payment_transactions` (`owner_id`,`created_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `payment_transactions_provider_reference_idx` ON `payment_transactions` (`provider_reference`);--> statement-breakpoint
CREATE TABLE `payment_webhook_events` (
	`delivery_id` text PRIMARY KEY NOT NULL,
	`event_type` text NOT NULL,
	`provider_reference` text,
	`received_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE TABLE `subscriptions` (
	`owner_id` text PRIMARY KEY NOT NULL,
	`plan` text DEFAULT 'boutique' NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`monthly_amount` integer DEFAULT 10000 NOT NULL,
	`currency` text DEFAULT 'XOF' NOT NULL,
	`provider` text DEFAULT 'geniuspay' NOT NULL,
	`current_period_end` text,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
