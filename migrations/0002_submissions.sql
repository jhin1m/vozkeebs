CREATE TABLE `settings` (
	`id` integer PRIMARY KEY NOT NULL,
	`vnd_per_usd` integer,
	`updated_at` text NOT NULL,
	CONSTRAINT "settings_one_row" CHECK("settings"."id" = 1)
);
--> statement-breakpoint
CREATE TABLE `submission_counts` (
	`day` text NOT NULL,
	`network_hash` text NOT NULL,
	`count` integer NOT NULL,
	PRIMARY KEY(`day`, `network_hash`)
);
--> statement-breakpoint
ALTER TABLE `price_points` ADD `exchange_rate` integer;