CREATE TABLE `user_snapshots` (
	`owner_id` text PRIMARY KEY NOT NULL,
	`owner_email` text NOT NULL,
	`payload` text NOT NULL,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
