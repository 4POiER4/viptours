CREATE TABLE `channel_messages` (
	`id` text PRIMARY KEY NOT NULL,
	`channel` text NOT NULL,
	`conversation` text NOT NULL,
	`body` text NOT NULL,
	`state` text DEFAULT 'new' NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `conversation_history` ON `channel_messages` (`conversation`,`created_at`);--> statement-breakpoint
CREATE TABLE `notification_jobs` (
	`id` text PRIMARY KEY NOT NULL,
	`channel` text NOT NULL,
	`message` text NOT NULL,
	`state` text DEFAULT 'pending' NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`next_at` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `content_revisions` (
	`id` text PRIMARY KEY NOT NULL,
	`section` text NOT NULL,
	`author` text NOT NULL,
	`before` text NOT NULL,
	`after` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `staff_accounts` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`password` text NOT NULL,
	`role` text NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	`totp` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `staff_accounts_email_unique` ON `staff_accounts` (`email`);--> statement-breakpoint
ALTER TABLE `stage_reservations` ADD `document_state` text DEFAULT 'waiting' NOT NULL;--> statement-breakpoint
ALTER TABLE `stage_reservations` ADD `change_note` text DEFAULT '' NOT NULL;--> statement-breakpoint
UPDATE stage_reservations SET document_state = CASE
 WHEN status IN ('cancelled','rejected') THEN 'withdrawn'
 WHEN status='confirmed' AND (kind!='flight' OR payment IN ('paid','refund_requested')) THEN 'issued'
 ELSE 'waiting' END;
