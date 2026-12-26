CREATE TABLE IF NOT EXISTS `listener_favorites` (
	`user_id` text NOT NULL,
	`song_id` text NOT NULL,
	`created_at` integer NOT NULL,
	PRIMARY KEY(`user_id`, `song_id`)
);
CREATE TABLE IF NOT EXISTS `listener_feedback` (
	`id` text PRIMARY KEY NOT NULL,
	`visitor` text NOT NULL,
	`name` text,
	`message` text NOT NULL,
	`created_at` integer NOT NULL,
	`archived_at` integer
);
CREATE TABLE IF NOT EXISTS `listener_note_awards` (
	`request_id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`song_id` text NOT NULL,
	`earned_at` integer NOT NULL
);
CREATE TABLE IF NOT EXISTS `listener_profiles` (
	`user_id` text PRIMARY KEY NOT NULL,
	`name` text DEFAULT 'Music lover' NOT NULL,
	`theme` text DEFAULT 'ocean' NOT NULL,
	`featured` text DEFAULT '[]' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
, `placements` text DEFAULT '[]' NOT NULL, `sticker_unlock_through` integer DEFAULT 0 NOT NULL);
CREATE TABLE IF NOT EXISTS `listener_requests` (
	`id` text PRIMARY KEY NOT NULL,
	`song_id` text NOT NULL,
	`visitor` text NOT NULL,
	`created_at` integer NOT NULL
, `played_at` integer, `show_id` text DEFAULT 'initial' NOT NULL, `requester_name` text, `user_id` text);
CREATE TABLE IF NOT EXISTS `listener_reward_purchases` (
	`user_id` text NOT NULL,
	`reward_id` text NOT NULL,
	`cost` integer NOT NULL,
	`purchased_at` integer NOT NULL,
	PRIMARY KEY(`user_id`, `reward_id`)
);
CREATE TABLE IF NOT EXISTS `listener_sticker_books` (
	`user_id` text PRIMARY KEY NOT NULL,
	`title` text DEFAULT 'My sticker book' NOT NULL,
	`pages` text DEFAULT '[]' NOT NULL,
	`revision` integer DEFAULT 0 NOT NULL,
	`updated_at` integer NOT NULL
);
CREATE TABLE IF NOT EXISTS midibard_aliases (file_key TEXT PRIMARY KEY, song_id TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS `midibard_api_announcements` (
	`api_event_id` text PRIMARY KEY NOT NULL,
	`companion_event_id` text NOT NULL,
	`show_id` text NOT NULL,
	`created_at` integer NOT NULL
);
CREATE TABLE IF NOT EXISTS `midibard_api_health` (
	`id` text PRIMARY KEY NOT NULL,
	`last_seen` integer NOT NULL
);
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
CREATE TABLE IF NOT EXISTS `midibard_companion_health` (
	`id` text PRIMARY KEY NOT NULL,
	`last_seen` integer NOT NULL
);
CREATE TABLE IF NOT EXISTS midibard_connection (id TEXT PRIMARY KEY, token_hash TEXT, last_seen INTEGER, last_file TEXT, last_match TEXT);
CREATE TABLE IF NOT EXISTS `midibard_connection_diagnostics` (
	`id` text PRIMARY KEY NOT NULL,
	`code` text NOT NULL,
	`occurred_at` integer NOT NULL
);
CREATE TABLE IF NOT EXISTS `midibard_connection_refresh` (
	`id` text PRIMARY KEY NOT NULL,
	`requested_at` integer NOT NULL,
	`confirmed_at` integer
);
CREATE TABLE IF NOT EXISTS midibard_events (id TEXT PRIMARY KEY, show_id TEXT NOT NULL, file_name TEXT NOT NULL, song_id TEXT, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS `midibard_ignored_files` (
	`file_key` text PRIMARY KEY NOT NULL,
	`file_name` text NOT NULL
);
CREATE TABLE IF NOT EXISTS `midibard_match_resets` (
	`file_key` text PRIMARY KEY NOT NULL
);
CREATE TABLE IF NOT EXISTS `midibard_playback` (
	`id` text PRIMARY KEY NOT NULL,
	`show_id` text NOT NULL,
	`event_id` text NOT NULL,
	`song_id` text,
	`file_name` text NOT NULL,
	`announcement` text,
	`playing` integer DEFAULT 0 NOT NULL,
	`updated_at` integer NOT NULL
);
CREATE TABLE IF NOT EXISTS `request_budget_revision` (
	`id` text PRIMARY KEY NOT NULL,
	`revision` integer DEFAULT 0 NOT NULL
);
CREATE TABLE IF NOT EXISTS `show_manual_plays` (
	`id` text PRIMARY KEY NOT NULL,
	`show_id` text NOT NULL,
	`song_id` text NOT NULL,
	`created_at` integer NOT NULL
);
CREATE TABLE IF NOT EXISTS `show_plays` (
	`id` text PRIMARY KEY NOT NULL,
	`show_id` text NOT NULL,
	`song_id` text NOT NULL
);
CREATE TABLE IF NOT EXISTS `show_state` (
	`id` text PRIMARY KEY NOT NULL,
	`show_id` text NOT NULL
);
CREATE TABLE IF NOT EXISTS `song_durations` (
	`song_id` text PRIMARY KEY NOT NULL,
	`seconds` integer NOT NULL,
	`updated_at` integer NOT NULL
);
CREATE TABLE IF NOT EXISTS `song_edits` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`artist` text NOT NULL,
	`song_set` text NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`updated_at` integer NOT NULL
, `removed_at` integer);
CREATE INDEX IF NOT EXISTS `feedback_archive_time_idx` ON `listener_feedback` (`archived_at`,`created_at`);
CREATE INDEX IF NOT EXISTS `feedback_visitor_time_idx` ON `listener_feedback` (`visitor`,`created_at`);
CREATE INDEX IF NOT EXISTS `listener_notes_user_idx` ON `listener_note_awards` (`user_id`);
CREATE INDEX IF NOT EXISTS `manual_plays_show_idx` ON `show_manual_plays` (`show_id`);
CREATE UNIQUE INDEX IF NOT EXISTS `midibard_api_announcements_companion_event_id_unique` ON `midibard_api_announcements` (`companion_event_id`);
CREATE INDEX IF NOT EXISTS `requests_show_pending_time_idx` ON `listener_requests` (`show_id`,`played_at`,`created_at`,`id`);
CREATE INDEX IF NOT EXISTS `requests_show_song_idx` ON `listener_requests` (`show_id`,`song_id`);
CREATE INDEX IF NOT EXISTS `requests_song_idx` ON `listener_requests` (`song_id`);
CREATE INDEX IF NOT EXISTS `requests_user_time_idx` ON `listener_requests` (`user_id`,`created_at`);
CREATE INDEX IF NOT EXISTS `requests_visitor_time_idx` ON `listener_requests` (`visitor`,`created_at`);
CREATE TRIGGER IF NOT EXISTS budget_listener_requests_delete AFTER DELETE ON listener_requests BEGIN INSERT INTO request_budget_revision(id,revision) VALUES ('current',1) ON CONFLICT(id) DO UPDATE SET revision=revision+1; END;
CREATE TRIGGER IF NOT EXISTS budget_listener_requests_insert AFTER INSERT ON listener_requests BEGIN INSERT INTO request_budget_revision(id,revision) VALUES ('current',1) ON CONFLICT(id) DO UPDATE SET revision=revision+1; END;
CREATE TRIGGER IF NOT EXISTS budget_listener_requests_update AFTER UPDATE ON listener_requests BEGIN INSERT INTO request_budget_revision(id,revision) VALUES ('current',1) ON CONFLICT(id) DO UPDATE SET revision=revision+1; END;
CREATE TRIGGER IF NOT EXISTS budget_midibard_events_delete AFTER DELETE ON midibard_events BEGIN INSERT INTO request_budget_revision(id,revision) VALUES ('current',1) ON CONFLICT(id) DO UPDATE SET revision=revision+1; END;
CREATE TRIGGER IF NOT EXISTS budget_midibard_events_insert AFTER INSERT ON midibard_events BEGIN INSERT INTO request_budget_revision(id,revision) VALUES ('current',1) ON CONFLICT(id) DO UPDATE SET revision=revision+1; END;
CREATE TRIGGER IF NOT EXISTS budget_midibard_events_update AFTER UPDATE ON midibard_events BEGIN INSERT INTO request_budget_revision(id,revision) VALUES ('current',1) ON CONFLICT(id) DO UPDATE SET revision=revision+1; END;
CREATE TRIGGER IF NOT EXISTS budget_midibard_ignored_delete AFTER DELETE ON midibard_ignored_files BEGIN INSERT INTO request_budget_revision(id,revision) VALUES ('current',1) ON CONFLICT(id) DO UPDATE SET revision=revision+1; END;
CREATE TRIGGER IF NOT EXISTS budget_midibard_ignored_insert AFTER INSERT ON midibard_ignored_files BEGIN INSERT INTO request_budget_revision(id,revision) VALUES ('current',1) ON CONFLICT(id) DO UPDATE SET revision=revision+1; END;
CREATE TRIGGER IF NOT EXISTS budget_show_manual_plays_delete AFTER DELETE ON show_manual_plays BEGIN INSERT INTO request_budget_revision(id,revision) VALUES ('current',1) ON CONFLICT(id) DO UPDATE SET revision=revision+1; END;
CREATE TRIGGER IF NOT EXISTS budget_show_manual_plays_insert AFTER INSERT ON show_manual_plays BEGIN INSERT INTO request_budget_revision(id,revision) VALUES ('current',1) ON CONFLICT(id) DO UPDATE SET revision=revision+1; END;
CREATE TRIGGER IF NOT EXISTS budget_show_manual_plays_update AFTER UPDATE ON show_manual_plays BEGIN INSERT INTO request_budget_revision(id,revision) VALUES ('current',1) ON CONFLICT(id) DO UPDATE SET revision=revision+1; END;
CREATE TRIGGER IF NOT EXISTS budget_show_plays_delete AFTER DELETE ON show_plays BEGIN INSERT INTO request_budget_revision(id,revision) VALUES ('current',1) ON CONFLICT(id) DO UPDATE SET revision=revision+1; END;
CREATE TRIGGER IF NOT EXISTS budget_show_plays_insert AFTER INSERT ON show_plays BEGIN INSERT INTO request_budget_revision(id,revision) VALUES ('current',1) ON CONFLICT(id) DO UPDATE SET revision=revision+1; END;
CREATE TRIGGER IF NOT EXISTS budget_show_plays_update AFTER UPDATE ON show_plays BEGIN INSERT INTO request_budget_revision(id,revision) VALUES ('current',1) ON CONFLICT(id) DO UPDATE SET revision=revision+1; END;
CREATE TRIGGER IF NOT EXISTS budget_show_state_delete AFTER DELETE ON show_state WHEN OLD.id IN ('current','hour-limit','requests-open') BEGIN INSERT INTO request_budget_revision(id,revision) VALUES ('current',1) ON CONFLICT(id) DO UPDATE SET revision=revision+1; END;
CREATE TRIGGER IF NOT EXISTS budget_show_state_insert AFTER INSERT ON show_state WHEN NEW.id IN ('current','hour-limit','requests-open') BEGIN INSERT INTO request_budget_revision(id,revision) VALUES ('current',1) ON CONFLICT(id) DO UPDATE SET revision=revision+1; END;
CREATE TRIGGER IF NOT EXISTS budget_show_state_update AFTER UPDATE ON show_state WHEN NEW.id IN ('current','hour-limit','requests-open') BEGIN INSERT INTO request_budget_revision(id,revision) VALUES ('current',1) ON CONFLICT(id) DO UPDATE SET revision=revision+1; END;
CREATE TRIGGER IF NOT EXISTS budget_song_durations_delete AFTER DELETE ON song_durations BEGIN INSERT INTO request_budget_revision(id,revision) VALUES ('current',1) ON CONFLICT(id) DO UPDATE SET revision=revision+1; END;
CREATE TRIGGER IF NOT EXISTS budget_song_durations_insert AFTER INSERT ON song_durations BEGIN INSERT INTO request_budget_revision(id,revision) VALUES ('current',1) ON CONFLICT(id) DO UPDATE SET revision=revision+1; END;
CREATE TRIGGER IF NOT EXISTS budget_song_durations_update AFTER UPDATE ON song_durations BEGIN INSERT INTO request_budget_revision(id,revision) VALUES ('current',1) ON CONFLICT(id) DO UPDATE SET revision=revision+1; END;
CREATE TRIGGER IF NOT EXISTS budget_song_edits_delete AFTER DELETE ON song_edits BEGIN INSERT INTO request_budget_revision(id,revision) VALUES ('current',1) ON CONFLICT(id) DO UPDATE SET revision=revision+1; END;
CREATE TRIGGER IF NOT EXISTS budget_song_edits_insert AFTER INSERT ON song_edits BEGIN INSERT INTO request_budget_revision(id,revision) VALUES ('current',1) ON CONFLICT(id) DO UPDATE SET revision=revision+1; END;
CREATE TRIGGER IF NOT EXISTS budget_song_edits_update AFTER UPDATE ON song_edits BEGIN INSERT INTO request_budget_revision(id,revision) VALUES ('current',1) ON CONFLICT(id) DO UPDATE SET revision=revision+1; END;
