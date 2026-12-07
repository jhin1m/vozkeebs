CREATE TABLE `articles` (
	`id` integer PRIMARY KEY NOT NULL,
	`slug` text NOT NULL,
	`title` text NOT NULL,
	`summary` text DEFAULT '' NOT NULL,
	`body` text DEFAULT '' NOT NULL,
	`cover_image_id` integer,
	`author` text NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`published_at` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`cover_image_id`) REFERENCES `images`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `articles_slug_unique` ON `articles` (`slug`);--> statement-breakpoint
CREATE TABLE `audit_log` (
	`id` integer PRIMARY KEY NOT NULL,
	`actor` text NOT NULL,
	`action` text NOT NULL,
	`entity_type` text NOT NULL,
	`entity_id` integer NOT NULL,
	`before` text,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `audit_log_entity` ON `audit_log` (`entity_type`,`entity_id`);--> statement-breakpoint
CREATE TABLE `boards` (
	`id` integer PRIMARY KEY NOT NULL,
	`slug` text NOT NULL,
	`name` text NOT NULL,
	`maker` text NOT NULL,
	`layout` text NOT NULL,
	`mounting` text,
	`ship_years` text,
	`notes` text DEFAULT '[]' NOT NULL,
	`is_rare` integer DEFAULT false NOT NULL,
	`retail_min` integer,
	`retail_max` integer,
	`market_min` integer,
	`market_max` integer,
	`topic_id` integer,
	`is_hidden` integer DEFAULT false NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT "boards_retail_range" CHECK(("boards"."retail_min" is null and "boards"."retail_max" is null) or ("boards"."retail_min" is not null and "boards"."retail_max" is not null and "boards"."retail_min" <= "boards"."retail_max")),
	CONSTRAINT "boards_market_range" CHECK(("boards"."market_min" is null and "boards"."market_max" is null) or ("boards"."market_min" is not null and "boards"."market_max" is not null and "boards"."market_min" <= "boards"."market_max"))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `boards_slug_unique` ON `boards` (`slug`);--> statement-breakpoint
CREATE TABLE `images` (
	`id` integer PRIMARY KEY NOT NULL,
	`board_id` integer,
	`project_id` integer,
	`article_id` integer,
	`large_file` text NOT NULL,
	`small_file` text NOT NULL,
	`width` integer NOT NULL,
	`height` integer NOT NULL,
	`author` text,
	`source_url` text,
	`position` integer DEFAULT 0 NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`board_id`) REFERENCES `boards`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`article_id`) REFERENCES `articles`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "images_one_owner" CHECK(("images"."board_id" is not null) + ("images"."project_id" is not null) + ("images"."article_id" is not null) = 1)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `images_board_file` ON `images` (`board_id`,`large_file`);--> statement-breakpoint
CREATE UNIQUE INDEX `images_project_file` ON `images` (`project_id`,`large_file`);--> statement-breakpoint
CREATE UNIQUE INDEX `images_article_file` ON `images` (`article_id`,`large_file`);--> statement-breakpoint
CREATE TABLE `price_points` (
	`id` integer PRIMARY KEY NOT NULL,
	`board_id` integer NOT NULL,
	`market_min` integer NOT NULL,
	`market_max` integer NOT NULL,
	`source` text NOT NULL,
	`evidence_url` text,
	`observed_on` text NOT NULL,
	`original_amount` integer,
	`original_currency` text,
	`created_at` text NOT NULL,
	FOREIGN KEY (`board_id`) REFERENCES `boards`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "price_points_range" CHECK("price_points"."market_min" <= "price_points"."market_max")
);
--> statement-breakpoint
CREATE INDEX `price_points_board` ON `price_points` (`board_id`,`observed_on`);--> statement-breakpoint
CREATE TABLE `projects` (
	`id` integer PRIMARY KEY NOT NULL,
	`topic_id` integer NOT NULL,
	`kind` text NOT NULL,
	`category` text NOT NULL,
	`name` text NOT NULL,
	`author` text,
	`opens_on` text,
	`closes_on` text,
	`stage` text DEFAULT 'auto' NOT NULL,
	`summary` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `projects_topic_id_unique` ON `projects` (`topic_id`);--> statement-breakpoint
CREATE TABLE `review_items` (
	`id` integer PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`board_id` integer,
	`project_id` integer,
	`proposal` text NOT NULL,
	`flags` text DEFAULT '[]' NOT NULL,
	`subject` text,
	`fingerprint` text,
	`reviewed_by` text,
	`reviewed_at` text,
	`created_at` text NOT NULL,
	FOREIGN KEY (`board_id`) REFERENCES `boards`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `review_items_queue` ON `review_items` (`status`,`kind`,`created_at`);--> statement-breakpoint
CREATE INDEX `review_items_subject` ON `review_items` (`subject`,`fingerprint`);--> statement-breakpoint
CREATE UNIQUE INDEX `review_items_one_pending` ON `review_items` (`subject`) WHERE "review_items"."status" = 'pending';