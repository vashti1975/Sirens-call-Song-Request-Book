CREATE TABLE `listener_sticker_books` (
	`user_id` text PRIMARY KEY NOT NULL,
	`title` text DEFAULT 'My sticker book' NOT NULL,
	`pages` text DEFAULT '[]' NOT NULL,
	`revision` integer DEFAULT 0 NOT NULL,
	`updated_at` integer NOT NULL
);
