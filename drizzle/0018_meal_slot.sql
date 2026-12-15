-- meals.meal_tag_id stays: it sits in a table-level FOREIGN KEY, so it can't be dropped without rebuilding meals, and D1 ignores PRAGMA foreign_keys=OFF, so a rebuild would CASCADE away meal_finishes and cook_logs.meal_id.
-- A slot-less meal on the same day as a dinner meal makes the unique index fail; D1 then rolls the whole migration back.
DROP INDEX `meals_household_day_meal_unique`;--> statement-breakpoint
ALTER TABLE `meals` ADD `meal` text DEFAULT 'dinner' NOT NULL;--> statement-breakpoint
UPDATE `meals` SET `meal` = CASE (SELECT t.`name` FROM `tags` t WHERE t.`id` = `meals`.`meal_tag_id`)
	WHEN '朝食' THEN 'breakfast' WHEN '昼食' THEN 'lunch' WHEN '間食' THEN 'snack' WHEN '夜食' THEN 'late' ELSE 'dinner' END;--> statement-breakpoint
CREATE UNIQUE INDEX `meals_household_day_slot_unique` ON `meals` (`household_id`,`eaten_on`,`meal`);--> statement-breakpoint
ALTER TABLE `meal_plans` ADD `meal` text DEFAULT 'dinner' NOT NULL;--> statement-breakpoint
UPDATE `meal_plans` SET `meal` = CASE (SELECT t.`name` FROM `tags` t WHERE t.`id` = `meal_plans`.`meal_tag_id`)
	WHEN '朝食' THEN 'breakfast' WHEN '昼食' THEN 'lunch' WHEN '間食' THEN 'snack' WHEN '夜食' THEN 'late' ELSE 'dinner' END;--> statement-breakpoint
ALTER TABLE `meal_plans` DROP COLUMN `meal_tag_id`;--> statement-breakpoint
DELETE FROM `tags` WHERE `kind` = 'meal';--> statement-breakpoint
UPDATE `tags` SET `created_at` = unixepoch('subsec') * 1000 WHERE `created_at` < 1000000000000;
