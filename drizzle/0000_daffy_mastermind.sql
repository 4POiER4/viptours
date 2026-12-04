CREATE TABLE `tour_requests` (
	`reference` text PRIMARY KEY NOT NULL,
	`status_token` text NOT NULL,
	`idempotency_key` text NOT NULL,
	`fingerprint` text NOT NULL,
	`tour_slug` text NOT NULL,
	`tour_name` text NOT NULL,
	`destination` text NOT NULL,
	`departure` text NOT NULL,
	`nights` integer NOT NULL,
	`adults` integer NOT NULL,
	`children` integer NOT NULL,
	`total_byn` integer NOT NULL,
	`name` text NOT NULL,
	`contact` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `tour_requests_status_token_unique` ON `tour_requests` (`status_token`);--> statement-breakpoint
CREATE UNIQUE INDEX `tour_requests_idempotency_key_unique` ON `tour_requests` (`idempotency_key`);