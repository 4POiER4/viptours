CREATE TABLE `stage_agencies` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`name` text NOT NULL,
	`unp` text NOT NULL,
	`email` text NOT NULL,
	`phone` text NOT NULL,
	`contact_name` text NOT NULL,
	`status` text NOT NULL,
	`document` text,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `stage_agencies_owner_unp` ON `stage_agencies` (`owner`,`unp`);--> statement-breakpoint
CREATE TABLE `stage_agency_members` (
	`id` text PRIMARY KEY NOT NULL,
	`agency_id` text NOT NULL,
	`email` text NOT NULL,
	`role` text NOT NULL,
	`active` integer DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE `stage_audit_events` (
	`id` text PRIMARY KEY NOT NULL,
	`scope` text NOT NULL,
	`entity` text NOT NULL,
	`event` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `stage_audit_events_scope` ON `stage_audit_events` (`scope`,`created_at`);--> statement-breakpoint
CREATE TABLE `stage_reservations` (
	`reference` text PRIMARY KEY NOT NULL,
	`token` text NOT NULL,
	`idempotency_key` text NOT NULL,
	`fingerprint` text NOT NULL,
	`scope` text NOT NULL,
	`agency_id` text,
	`kind` text NOT NULL,
	`offer` text NOT NULL,
	`name` text NOT NULL,
	`route` text NOT NULL,
	`departure` text NOT NULL,
	`fare` text NOT NULL,
	`return_date` text,
	`participants` integer NOT NULL,
	`travelers` text NOT NULL,
	`contact` text NOT NULL,
	`original_price` integer NOT NULL,
	`price` integer NOT NULL,
	`promo` text,
	`discount` integer DEFAULT 0 NOT NULL,
	`pending_price` integer,
	`status` text NOT NULL,
	`payment` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `stage_reservations_token_unique` ON `stage_reservations` (`token`);--> statement-breakpoint
CREATE UNIQUE INDEX `stage_reservations_idempotency_key_unique` ON `stage_reservations` (`idempotency_key`);--> statement-breakpoint
CREATE INDEX `stage_reservations_agency` ON `stage_reservations` (`agency_id`);--> statement-breakpoint
CREATE INDEX `stage_reservations_capacity` ON `stage_reservations` (`scope`,`offer`,`departure`,`status`);--> statement-breakpoint
CREATE TABLE `stage_selections` (
	`id` text PRIMARY KEY NOT NULL,
	`agency_id` text NOT NULL,
	`title` text NOT NULL,
	`offers` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `stage_settings` (
	`key` text PRIMARY KEY NOT NULL,
	`scope` text NOT NULL,
	`value` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `stage_settings_scope` ON `stage_settings` (`scope`);--> statement-breakpoint
ALTER TABLE `tour_requests` ADD `service` text DEFAULT 'tour' NOT NULL;--> statement-breakpoint
ALTER TABLE `tour_requests` ADD `details` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `tour_requests` ADD `scope` text DEFAULT 'sample' NOT NULL;--> statement-breakpoint
ALTER TABLE `tour_requests` ADD `agency_id` text;--> statement-breakpoint
ALTER TABLE `tour_requests` ADD `promo` text;--> statement-breakpoint
ALTER TABLE `tour_requests` ADD `discount` integer DEFAULT 0 NOT NULL;