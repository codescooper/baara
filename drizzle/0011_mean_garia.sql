CREATE TABLE `access_audit_events` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`member_id` text,
	`subject_user_id` text,
	`actor_user_id` text NOT NULL,
	`actor_email` text NOT NULL,
	`action` text NOT NULL,
	`permission_key` text,
	`grant_id` text,
	`before_json` text DEFAULT '{}' NOT NULL,
	`after_json` text DEFAULT '{}' NOT NULL,
	`reason` text DEFAULT '' NOT NULL,
	`metadata` text DEFAULT '{}' NOT NULL,
	`previous_hash` text DEFAULT '' NOT NULL,
	`event_hash` text NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE INDEX `access_audit_owner_created_idx` ON `access_audit_events` (`owner_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `access_audit_member_created_idx` ON `access_audit_events` (`member_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `access_grants` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`member_id` text NOT NULL,
	`permission_key` text NOT NULL,
	`effect` text NOT NULL,
	`starts_at` text NOT NULL,
	`ends_at` text NOT NULL,
	`reason` text NOT NULL,
	`created_by` text NOT NULL,
	`revoked_by` text,
	`revoked_at` text,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE INDEX `access_grants_member_window_idx` ON `access_grants` (`member_id`,`starts_at`,`ends_at`);--> statement-breakpoint
CREATE INDEX `access_grants_owner_created_idx` ON `access_grants` (`owner_id`,`created_at`);