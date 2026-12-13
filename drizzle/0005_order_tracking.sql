DROP INDEX `stage_reservations_capacity`;--> statement-breakpoint
ALTER TABLE `stage_reservations` ADD `commission` integer DEFAULT 5 NOT NULL;--> statement-breakpoint
ALTER TABLE `stage_reservations` ADD `source` text DEFAULT 'site' NOT NULL;--> statement-breakpoint
ALTER TABLE `stage_reservations` ADD `campaign` text DEFAULT '' NOT NULL;--> statement-breakpoint
CREATE INDEX `stage_reservations_capacity` ON `stage_reservations` (`kind`,`offer`,`departure`,`status`);--> statement-breakpoint
ALTER TABLE `stage_agencies` ADD `commission` integer DEFAULT 5 NOT NULL;--> statement-breakpoint
ALTER TABLE `tour_requests` ADD `source` text DEFAULT 'site' NOT NULL;--> statement-breakpoint
ALTER TABLE `tour_requests` ADD `campaign` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `tour_requests` ADD `dialog` text DEFAULT '' NOT NULL;