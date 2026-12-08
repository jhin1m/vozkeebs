ALTER TABLE `boards` ADD `intro` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `boards` ADD `typing_angle` text;--> statement-breakpoint
ALTER TABLE `boards` ADD `case_material` text;--> statement-breakpoint
ALTER TABLE `boards` ADD `weight` text;--> statement-breakpoint
ALTER TABLE `boards` ADD `pcb` text;--> statement-breakpoint
ALTER TABLE `boards` ADD `plate` text;--> statement-breakpoint
ALTER TABLE `boards` ADD `videos` text DEFAULT '[]' NOT NULL;