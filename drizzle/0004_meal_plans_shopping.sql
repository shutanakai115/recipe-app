CREATE TABLE `meal_plans` (
	`id` text PRIMARY KEY NOT NULL,
	`household_id` text NOT NULL,
	`dish_id` text NOT NULL,
	`planned_on` text NOT NULL,
	`note` text,
	`cook_log_id` text,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	FOREIGN KEY (`household_id`) REFERENCES `households`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`dish_id`) REFERENCES `dishes`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`cook_log_id`) REFERENCES `cook_logs`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `meal_plans_cook_log_id_unique` ON `meal_plans` (`cook_log_id`);--> statement-breakpoint
CREATE INDEX `meal_plans_household_planned_on_idx` ON `meal_plans` (`household_id`,`planned_on`);--> statement-breakpoint
CREATE INDEX `meal_plans_dish_idx` ON `meal_plans` (`dish_id`);--> statement-breakpoint
CREATE TABLE `shopping_items` (
	`id` text PRIMARY KEY NOT NULL,
	`household_id` text NOT NULL,
	`text` text NOT NULL,
	`meal_plan_id` text,
	`checked_at` integer,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`household_id`) REFERENCES `households`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`meal_plan_id`) REFERENCES `meal_plans`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `shopping_items_household_idx` ON `shopping_items` (`household_id`);--> statement-breakpoint
CREATE INDEX `shopping_items_meal_plan_idx` ON `shopping_items` (`meal_plan_id`);