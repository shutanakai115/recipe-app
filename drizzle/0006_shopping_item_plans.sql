-- 品目と予定の結び付きを shopping_item_plans に移す。shopping_items を作り直す前に控えておく
CREATE TABLE `__shopping_links` AS SELECT `id` AS `item_id`, `meal_plan_id` FROM `shopping_items` WHERE `meal_plan_id` IS NOT NULL;--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_shopping_items` (
	`id` text PRIMARY KEY NOT NULL,
	`household_id` text NOT NULL,
	`text` text NOT NULL,
	`amount` real,
	`unit` text,
	`checked_at` integer,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`household_id`) REFERENCES `households`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
INSERT INTO `__new_shopping_items`("id", "household_id", "text", "amount", "unit", "checked_at", "created_at", "updated_at") SELECT "id", "household_id", "text", "amount", "unit", "checked_at", "created_at", "updated_at" FROM `shopping_items`;--> statement-breakpoint
DROP TABLE `shopping_items`;--> statement-breakpoint
ALTER TABLE `__new_shopping_items` RENAME TO `shopping_items`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `shopping_items_household_idx` ON `shopping_items` (`household_id`);--> statement-breakpoint
CREATE TABLE `shopping_item_plans` (
	`item_id` text NOT NULL,
	`meal_plan_id` text NOT NULL,
	PRIMARY KEY(`item_id`, `meal_plan_id`),
	FOREIGN KEY (`item_id`) REFERENCES `shopping_items`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`meal_plan_id`) REFERENCES `meal_plans`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `shopping_item_plans_meal_plan_idx` ON `shopping_item_plans` (`meal_plan_id`);--> statement-breakpoint
INSERT INTO `shopping_item_plans` (`item_id`, `meal_plan_id`) SELECT `item_id`, `meal_plan_id` FROM `__shopping_links`;--> statement-breakpoint
DROP TABLE `__shopping_links`;
