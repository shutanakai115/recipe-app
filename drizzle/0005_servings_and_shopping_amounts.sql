ALTER TABLE `dishes` ADD `servings` integer DEFAULT 2 NOT NULL;--> statement-breakpoint
ALTER TABLE `meal_plans` ADD `servings` integer DEFAULT 2 NOT NULL;--> statement-breakpoint
ALTER TABLE `meal_plans` ADD `listed_at` integer;--> statement-breakpoint
ALTER TABLE `shopping_items` ADD `amount` real;--> statement-breakpoint
ALTER TABLE `shopping_items` ADD `unit` text;--> statement-breakpoint
-- 今ある予定の人数は、家の外していないメンバーの数(0人なら1)にする
UPDATE `meal_plans` SET `servings` = max(1, (SELECT count(*) FROM `members` WHERE `members`.`household_id` = `meal_plans`.`household_id` AND `members`.`archived_at` IS NULL));--> statement-breakpoint
-- 今ある予定から足した物は「もう足した」予定にする(買い物リストを作り直したときに二度出さない)
UPDATE `meal_plans` SET `listed_at` = (unixepoch('subsec') * 1000) WHERE `id` IN (SELECT `meal_plan_id` FROM `shopping_items` WHERE `meal_plan_id` IS NOT NULL);
