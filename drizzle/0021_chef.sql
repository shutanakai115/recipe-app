CREATE TABLE `app_opens` (
	`household_id` text NOT NULL,
	`member_id` text NOT NULL,
	`opened_at` integer NOT NULL,
	PRIMARY KEY(`member_id`, `opened_at`),
	FOREIGN KEY (`household_id`) REFERENCES `households`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `app_opens_household_opened_idx` ON `app_opens` (`household_id`,`opened_at`);--> statement-breakpoint
CREATE TABLE `chef_cooks` (
	`meal_id` text PRIMARY KEY NOT NULL,
	`chef_id` text NOT NULL,
	`dish_id` text NOT NULL,
	`outcome` text NOT NULL,
	`happening` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	FOREIGN KEY (`meal_id`) REFERENCES `meals`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`chef_id`) REFERENCES `chefs`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`dish_id`) REFERENCES `dishes`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `chef_cooks_chef_dish_idx` ON `chef_cooks` (`chef_id`,`dish_id`);--> statement-breakpoint
CREATE TABLE `chef_forms` (
	`chef_id` text NOT NULL,
	`stage` text NOT NULL,
	`mood` text NOT NULL,
	`way` text,
	`temper` text NOT NULL,
	`hidden` text,
	`shiny` integer NOT NULL,
	`since` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	PRIMARY KEY(`chef_id`, `stage`),
	FOREIGN KEY (`chef_id`) REFERENCES `chefs`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `chefs` (
	`id` text PRIMARY KEY NOT NULL,
	`household_id` text NOT NULL,
	`name` text DEFAULT '' NOT NULL,
	`born_on` text NOT NULL,
	`graduated_on` text,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	FOREIGN KEY (`household_id`) REFERENCES `households`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `chefs_household_current_unique` ON `chefs` (`household_id`) WHERE "chefs"."graduated_on" is null;