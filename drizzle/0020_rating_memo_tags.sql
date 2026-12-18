UPDATE `tags` SET `kind` = 'rating' WHERE `kind` = 'reaction' AND `key` IN ('best', 'repeat', 'soso', 'dislike');--> statement-breakpoint
UPDATE `tags` SET `kind` = 'memo' WHERE `kind` = 'reaction';--> statement-breakpoint
INSERT INTO `tags` (`id`, `household_id`, `kind`, `name`, `key`)
SELECT lower(hex(randomblob(16))), h.`id`, 'rating', '微妙', 'meh'
FROM `households` h
WHERE NOT EXISTS (
	SELECT 1 FROM `tags` t WHERE t.`household_id` = h.`id` AND t.`kind` = 'rating' AND t.`name` = '微妙'
);--> statement-breakpoint
DELETE FROM `log_reactions`
WHERE EXISTS (
	SELECT 1
	FROM `tags` mine, `log_reactions` o
	JOIN `tags` other ON other.`id` = o.`tag_id`
	WHERE mine.`id` = `log_reactions`.`tag_id` AND mine.`kind` = 'rating'
		AND o.`log_id` = `log_reactions`.`log_id` AND o.`member_id` = `log_reactions`.`member_id`
		AND other.`kind` = 'rating'
		AND (CASE other.`key` WHEN 'best' THEN 2 WHEN 'repeat' THEN 1 WHEN 'soso' THEN 0 WHEN 'meh' THEN -1 WHEN 'dislike' THEN -2 END)
			> (CASE mine.`key` WHEN 'best' THEN 2 WHEN 'repeat' THEN 1 WHEN 'soso' THEN 0 WHEN 'meh' THEN -1 WHEN 'dislike' THEN -2 END)
);
