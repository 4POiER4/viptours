ALTER TABLE `tour_requests` ADD `status` text DEFAULT 'received' NOT NULL;--> statement-breakpoint
CREATE INDEX `tour_requests_scope_created` ON `tour_requests` (`scope`,`created_at`);