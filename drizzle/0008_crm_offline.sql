CREATE TABLE `crm_coupons` (
	`code` text PRIMARY KEY NOT NULL,
	`client` text NOT NULL,
	`data` text NOT NULL,
	`created` text NOT NULL,
	FOREIGN KEY (`client`) REFERENCES `records`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_coupon_client` ON `crm_coupons` (`client`);--> statement-breakpoint
CREATE TABLE `crm_jobs` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`source` text NOT NULL,
	`state` text NOT NULL,
	`total` integer NOT NULL,
	`done` integer DEFAULT 0 NOT NULL,
	`created` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `crm_letters` (
	`id` text PRIMARY KEY NOT NULL,
	`campaign` text NOT NULL,
	`client` text NOT NULL,
	`channel` text NOT NULL,
	`created` text NOT NULL,
	`state` text NOT NULL,
	`coupon` text,
	FOREIGN KEY (`client`) REFERENCES `records`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_letter_client` ON `crm_letters` (`client`,`channel`,`created`);--> statement-breakpoint
CREATE INDEX `idx_letter_campaign` ON `crm_letters` (`campaign`);--> statement-breakpoint
CREATE TABLE `crm_queue` (
	`id` text PRIMARY KEY NOT NULL,
	`job` text NOT NULL,
	`line` integer NOT NULL,
	`payload` text NOT NULL,
	`result` text NOT NULL,
	`target` text,
	`previous` text,
	`revision` integer
);
--> statement-breakpoint
CREATE INDEX `idx_queue_job` ON `crm_queue` (`job`,`line`);--> statement-breakpoint
CREATE INDEX `idx_queue_result` ON `crm_queue` (`job`,`result`);
--> statement-breakpoint
CREATE UNIQUE INDEX crm_external_key ON records(json_extract(data,'$.externalId')) WHERE json_extract(data,'$.externalId') IS NOT NULL AND json_extract(data,'$.externalId')<>'';
--> statement-breakpoint
CREATE INDEX crm_order ON records(kind,created);
--> statement-breakpoint
CREATE INDEX crm_thread_clients ON crm_threads(client);
