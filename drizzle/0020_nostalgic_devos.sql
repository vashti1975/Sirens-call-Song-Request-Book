CREATE TABLE IF NOT EXISTS `midibard_api_announcements` (
	`api_event_id` text PRIMARY KEY NOT NULL,
	`companion_event_id` text NOT NULL,
	`show_id` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `midibard_api_announcements_companion_event_id_unique` ON `midibard_api_announcements` (`companion_event_id`);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `midibard_api_health` (
	`id` text PRIMARY KEY NOT NULL,
	`last_seen` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `midibard_api_playback` (
	`id` text PRIMARY KEY NOT NULL,
	`source` text NOT NULL,
	`remote_id` text,
	`event_id` text,
	`state` text NOT NULL,
	`position_ms` integer NOT NULL,
	`show_id` text NOT NULL,
	`active` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `midibard_connection_diagnostics` (
	`id` text PRIMARY KEY NOT NULL,
	`code` text NOT NULL,
	`occurred_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `midibard_match_resets` (
	`file_key` text PRIMARY KEY NOT NULL
);
--> statement-breakpoint
CREATE INDEX `requests_show_pending_time_idx` ON `listener_requests` (`show_id`,`played_at`,`created_at`,`id`);--> statement-breakpoint
CREATE INDEX `requests_show_song_idx` ON `listener_requests` (`show_id`,`song_id`);