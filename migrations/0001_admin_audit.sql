ALTER TABLE `audit_log` ADD `after` text;--> statement-breakpoint
ALTER TABLE `projects` ADD `is_hidden` integer DEFAULT false NOT NULL;