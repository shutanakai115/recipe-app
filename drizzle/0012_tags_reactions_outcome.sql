-- 予定の状態・反応のタグとコメント・品目と時間のタグ(0012 で足し、0013 で★の表を消す)。
--
-- 本番に流す前に親が確かめること(0010 の頭の手順と一緒に流す)
--   1. 流す前の件数を控える:
--        SELECT (SELECT count(*) FROM households) AS households,
--               (SELECT count(*) FROM meal_plans) AS plans,
--               (SELECT count(*) FROM meal_plans WHERE cook_log_id IS NOT NULL) AS cooked_plans,
--               (SELECT count(*) FROM cook_logs) AS logs,
--               (SELECT count(*) FROM cook_logs WHERE comment IS NOT NULL) AS log_comments,
--               (SELECT count(*) FROM log_ratings) AS ratings;
--   2. 流したあと:
--      - tags = 家の数 × 13(反応4・品目5・時間4)
--      - meal_plans の件数が同じで、outcome = 'cooked' の数 = 流す前の cooked_plans、meal_tag_id が空の予定は 0 件
--      - cook_logs の件数とコメントの数が同じ(前の版のコメントは誰が書いたか分からないので、cook_logs.comment のまま残す)
--      - log_ratings は消える(★はやめた。移さない)
--
-- 足すのは新しい表と列だけで、表は作り直さない(親の表を作り直すと、子の行が CASCADE で消えるため)
CREATE TABLE `tags` (
	`id` text PRIMARY KEY NOT NULL,
	`household_id` text NOT NULL,
	`kind` text NOT NULL,
	`name` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	FOREIGN KEY (`household_id`) REFERENCES `households`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `tags_household_kind_name_unique` ON `tags` (`household_id`,`kind`,`name`);--> statement-breakpoint
CREATE TABLE `dish_tags` (
	`dish_id` text NOT NULL,
	`tag_id` text NOT NULL,
	PRIMARY KEY(`dish_id`, `tag_id`),
	FOREIGN KEY (`dish_id`) REFERENCES `dishes`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`tag_id`) REFERENCES `tags`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `dish_tags_tag_idx` ON `dish_tags` (`tag_id`);--> statement-breakpoint
CREATE TABLE `log_comments` (
	`log_id` text NOT NULL,
	`member_id` text NOT NULL,
	`comment` text NOT NULL,
	`updated_at` integer NOT NULL,
	PRIMARY KEY(`log_id`, `member_id`),
	FOREIGN KEY (`log_id`) REFERENCES `cook_logs`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `log_reactions` (
	`log_id` text NOT NULL,
	`member_id` text NOT NULL,
	`tag_id` text NOT NULL,
	PRIMARY KEY(`log_id`, `member_id`, `tag_id`),
	FOREIGN KEY (`log_id`) REFERENCES `cook_logs`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`tag_id`) REFERENCES `tags`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `log_reactions_tag_idx` ON `log_reactions` (`tag_id`);--> statement-breakpoint
ALTER TABLE `meal_plans` ADD `outcome` text;--> statement-breakpoint
-- drizzle-kit が書く ADD ... REFERENCES には ON DELETE が付かない。タグを消したら予定の時間を空にするので SET NULL を書き足した
ALTER TABLE `meal_plans` ADD `meal_tag_id` text REFERENCES `tags`(`id`) ON UPDATE no action ON DELETE set null;--> statement-breakpoint
-- 初めのタグ(src/lib/tags.ts の DEFAULT_TAGS と同じ順)。created_at は並べる順で、あとから足したタグ(時刻)より前に来る
INSERT INTO `tags` (`id`, `household_id`, `kind`, `name`, `created_at`)
SELECT lower(hex(randomblob(16))), h.`id`, d.column1, d.column2, d.column3
FROM `households` h
CROSS JOIN (VALUES
	('reaction', 'お気に入り', 1), ('reaction', 'また食べたい', 2), ('reaction', '苦手', 3), ('reaction', '失敗', 4),
	('course', '主食', 5), ('course', '主菜', 6), ('course', '副菜', 7), ('course', '汁物', 8), ('course', 'デザート', 9),
	('meal', '朝食', 10), ('meal', '昼食', 11), ('meal', '夕食', 12), ('meal', '夜食', 13)
) d;
--> statement-breakpoint
-- 記録と結んだ予定は「予定どおり作った」(前の版の記録はいつも予定の料理の記録)
UPDATE `meal_plans` SET `outcome` = 'cooked' WHERE `cook_log_id` IS NOT NULL;--> statement-breakpoint
-- 今ある予定の時間は夕食
UPDATE `meal_plans` SET `meal_tag_id` = (
	SELECT t.`id` FROM `tags` t WHERE t.`household_id` = `meal_plans`.`household_id` AND t.`kind` = 'meal' AND t.`name` = '夕食'
);
