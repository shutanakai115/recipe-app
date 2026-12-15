CREATE TABLE `meal_finishes` (
	`meal_id` text NOT NULL,
	`member_id` text NOT NULL,
	`finished_at` integer NOT NULL,
	PRIMARY KEY(`meal_id`, `member_id`),
	FOREIGN KEY (`meal_id`) REFERENCES `meals`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `meals` (
	`id` text PRIMARY KEY NOT NULL,
	`household_id` text NOT NULL,
	`eaten_on` text NOT NULL,
	`meal_tag_id` text,
	`started_by` text,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	FOREIGN KEY (`household_id`) REFERENCES `households`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`meal_tag_id`) REFERENCES `tags`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`started_by`) REFERENCES `members`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `meals_household_day_meal_unique` ON `meals` (`household_id`,`eaten_on`,`meal_tag_id`);--> statement-breakpoint
ALTER TABLE `cook_logs` ADD `meal_id` text REFERENCES meals(id) ON DELETE set null;--> statement-breakpoint
CREATE INDEX `cook_logs_meal_idx` ON `cook_logs` (`meal_id`);