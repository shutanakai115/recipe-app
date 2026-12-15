-- 時間のタグの朝食・昼食・間食・夕食・夜食(src/lib/tags.ts の DEFAULT_TAGS)をどの家にもそろえる。このあと時間のタグは足すことも消すこともできない。
-- 消してあった初めの時間は 0012 と同じ並びの値で作り直す。間食は昼食と夕食のあいだに並ぶよう、created_at を2つの真ん中に置く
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
-- 時間の無い予定・食事は夕食にする(予定を作るときの初期値と同じ)。同じ日の夕食がもう食事になっていれば、その食事は動かさない
UPDATE `meal_plans` SET `meal_tag_id` = (
	SELECT t.`id` FROM `tags` t WHERE t.`household_id` = `meal_plans`.`household_id` AND t.`kind` = 'meal' AND t.`name` = '夕食'
) WHERE `meal_tag_id` IS NULL;--> statement-breakpoint
UPDATE OR IGNORE `meals` SET `meal_tag_id` = (
	SELECT t.`id` FROM `tags` t WHERE t.`household_id` = `meals`.`household_id` AND t.`kind` = 'meal' AND t.`name` = '夕食'
) WHERE `meal_tag_id` IS NULL;
