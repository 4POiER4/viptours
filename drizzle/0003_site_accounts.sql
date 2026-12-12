CREATE TABLE `site_agency_invitations` (
	`member_id` text PRIMARY KEY NOT NULL,
	`token_hash` text NOT NULL,
	`expires_at` integer NOT NULL,
	FOREIGN KEY (`member_id`) REFERENCES `stage_agency_members`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `site_agency_invitations_token_hash_unique` ON `site_agency_invitations` (`token_hash`);--> statement-breakpoint
CREATE TABLE `site_accounts` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`password` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `site_accounts_email_unique` ON `site_accounts` (`email`);--> statement-breakpoint
CREATE TABLE `site_login_limits` (
	`key` text PRIMARY KEY NOT NULL,
	`hits` integer NOT NULL,
	`until` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `site_login_limits_expiry` ON `site_login_limits` (`until`);--> statement-breakpoint
CREATE TABLE `site_sessions` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`account_id` text NOT NULL,
	`role` text NOT NULL,
	`expires_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `site_sessions_expiry` ON `site_sessions` (`expires_at`);--> statement-breakpoint
ALTER TABLE `stage_agency_members` ADD `account_id` text;