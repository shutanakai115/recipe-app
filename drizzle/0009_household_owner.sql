ALTER TABLE `households` ADD `owner_member_id` text;--> statement-breakpoint
UPDATE `households` SET `owner_member_id` = (SELECT `id` FROM `members` WHERE `members`.`household_id` = `households`.`id` ORDER BY `created_at`, `id` LIMIT 1) WHERE `owner_member_id` IS NULL;
--> statement-breakpoint
UPDATE `sessions` SET `revoked_at` = CAST(unixepoch('subsec') * 1000 AS INTEGER) WHERE `revoked_at` IS NULL AND `member_id` IN (SELECT `id` FROM `members` WHERE `archived_at` IS NOT NULL);
