-- 反応のタグの名前を変える(「お気に入り」と「また食べたい」が似ていたため)。付いている反応はそのまま新しい名前で出る。
-- 新しい名前のタグがもうある家では変えない(同じ種類に同じ名前は2つ持てない)
UPDATE `tags` SET `name` = 'リピあり'
WHERE `kind` = 'reaction' AND `name` = 'また食べたい'
	AND NOT EXISTS (SELECT 1 FROM `tags` t WHERE t.`household_id` = `tags`.`household_id` AND t.`kind` = 'reaction' AND t.`name` = 'リピあり');--> statement-breakpoint
UPDATE `tags` SET `name` = '最高'
WHERE `kind` = 'reaction' AND `name` = 'お気に入り'
	AND NOT EXISTS (SELECT 1 FROM `tags` t WHERE t.`household_id` = `tags`.`household_id` AND t.`kind` = 'reaction' AND t.`name` = '最高');--> statement-breakpoint
-- 最初からあるタグ(src/lib/tags.ts の DEFAULT_TAGS)をどの家にもそろえる。最初からあるタグはこのあと消せない。
-- created_at は 0012 と同じ並べる順の値で、あとから足したタグ(時刻)より前に来る
INSERT INTO `tags` (`id`, `household_id`, `kind`, `name`, `created_at`)
SELECT lower(hex(randomblob(16))), h.`id`, d.column1, d.column2, d.column3
FROM `households` h
CROSS JOIN (VALUES
	('reaction', '最高', 1), ('reaction', 'リピあり', 2), ('reaction', '苦手', 3), ('reaction', '失敗', 4),
	('reaction', 'リベンジ', 4.1), ('reaction', 'レンジでラクチン', 4.2), ('reaction', 'soso', 4.3),
	('course', '主食', 5), ('course', '主菜', 6), ('course', '副菜', 7), ('course', '汁物', 8), ('course', 'デザート', 9)
) d
WHERE NOT EXISTS (
	SELECT 1 FROM `tags` t WHERE t.`household_id` = h.`id` AND t.`kind` = d.column1 AND t.`name` = d.column2
);
