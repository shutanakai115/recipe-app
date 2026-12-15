INSERT INTO `tags` (`id`, `household_id`, `kind`, `name`, `created_at`)
SELECT lower(hex(randomblob(16))), h.`id`, 'meal', d.`name`, d.`ord`
FROM `households` h,
	(SELECT '朝食' AS `name`, 10 AS `ord` UNION ALL SELECT '昼食', 11 UNION ALL SELECT '夕食', 12 UNION ALL SELECT '夜食', 13) d
WHERE NOT EXISTS (
	SELECT 1 FROM `tags` t WHERE t.`household_id` = h.`id` AND t.`kind` = 'meal' AND t.`name` = d.`name`
);--> statement-breakpoint
INSERT INTO `tags` (`id`, `household_id`, `kind`, `name`, `created_at`)
SELECT lower(hex(randomblob(16))), h.`id`, 'meal', '間食', (
	(SELECT t.`created_at` FROM `tags` t WHERE t.`household_id` = h.`id` AND t.`kind` = 'meal' AND t.`name` = '昼食') +
	(SELECT t.`created_at` FROM `tags` t WHERE t.`household_id` = h.`id` AND t.`kind` = 'meal' AND t.`name` = '夕食')
) / 2.0
FROM `households` h
WHERE NOT EXISTS (SELECT 1 FROM `tags` t WHERE t.`household_id` = h.`id` AND t.`kind` = 'meal' AND t.`name` = '間食');--> statement-breakpoint
UPDATE `meal_plans` SET `meal_tag_id` = (
	SELECT t.`id` FROM `tags` t WHERE t.`household_id` = `meal_plans`.`household_id` AND t.`kind` = 'meal' AND t.`name` = '夕食'
) WHERE `meal_tag_id` IS NULL;--> statement-breakpoint
UPDATE OR IGNORE `meals` SET `meal_tag_id` = (
	SELECT t.`id` FROM `tags` t WHERE t.`household_id` = `meals`.`household_id` AND t.`kind` = 'meal' AND t.`name` = '夕食'
) WHERE `meal_tag_id` IS NULL;
