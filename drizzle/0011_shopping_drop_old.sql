-- 0010 で移したあとの、前の版の表と列を消す。どれも子の表か、索引・外部キーに使っていない列なので、ほかの行は消えない
DROP TABLE `shopping_item_plans`;--> statement-breakpoint
ALTER TABLE `meal_plans` DROP COLUMN `listed_at`;--> statement-breakpoint
ALTER TABLE `shopping_items` DROP COLUMN `checked_at`;