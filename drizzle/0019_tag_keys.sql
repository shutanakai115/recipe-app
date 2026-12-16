ALTER TABLE `tags` ADD `key` text;--> statement-breakpoint
UPDATE `tags` SET `key` = (
	SELECT d.column3 FROM (VALUES
	('reaction', '最高', 'best'),
	('reaction', 'リピあり', 'repeat'),
	('reaction', '苦手', 'dislike'),
	('reaction', '失敗', 'failed'),
	('reaction', 'リベンジ', 'retry'),
	('reaction', 'レンジでラクチン', 'microwave'),
	('reaction', 'soso', 'soso'),
	('course', '主食', 'staple'),
	('course', '主菜', 'main'),
	('course', '副菜', 'side'),
	('course', '汁物', 'soup'),
	('course', 'デザート', 'dessert')
	) d WHERE d.column1 = `tags`.`kind` AND d.column2 = `tags`.`name`
);--> statement-breakpoint
CREATE UNIQUE INDEX `tags_household_key_unique` ON `tags` (`household_id`,`key`);