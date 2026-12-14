-- 買い物リストを「予定から毎回計算する」形に移す(0010 で移し、0011 で前の表と列を消す)。
--
-- 本番に流す前に親が確かめること
--   1. 戻せるように、今の bookmark を控える: pnpm exec wrangler d1 time-travel info jisui-log
--   2. 先に pnpm db:ingredients:remote を流す(材料の JSON を画面と同じ形にそろえる。この移し替えは材料の名前・単位を SQL で読むので、
--      そろっていないと、移せたはずの品目が手で足した物として残り、予定の材料と二重に出る)
--   3. 移す前の件数を控える(下の「移す品目」は 0010 で消えて印になる品目の数):
--        SELECT (SELECT count(*) FROM shopping_items) AS items,
--               (SELECT count(*) FROM shopping_items WHERE checked_at IS NOT NULL) AS checked,
--               (SELECT count(*) FROM shopping_item_plans) AS links,
--               (SELECT count(*) FROM meal_plans) AS plans,
--               (SELECT count(*) FROM meal_plans WHERE planned_on >= date('now', '+9 hours') AND cook_log_id IS NULL) AS open_plans,
--               (SELECT count(*) FROM meal_plans WHERE listed_at IS NOT NULL AND planned_on >= date('now', '+9 hours') AND cook_log_id IS NULL) AS open_listed;
--   4. 手元で pnpm db:check-migration が通ることを見る(本番の形をまねたデータで、移す前と後の買い物リストを比べる)
--   5. pnpm db:migrate:remote のあと、すぐ pnpm run deploy する(0011 で消す列を前の版の Worker が読むので、間があくと買い物リストが開けない)
--   6. 流したあと: meal_plans の件数が変わっていないこと(予定は1件も消さない)、shopping_items の件数 = 移す前 − 移した品目
--      (移した品目 = 今日以降のまだ作っていない予定に結び付いていて、その料理に同じ名前・単位の材料が今もある品目)
--
-- 移し方
--   - 今日以降のまだ作っていない予定に結び付いた品目で、その料理に今も同じ名前・単位・量の有無の材料があるもの(移せる品目)は、
--     予定から計算する行と同じになるので消す。買ってあった物は、その予定のその材料の分に「買った」の印を付ける
--   - 「買い物リストを作る」で足した予定(listed_at あり)の材料のうち、リストに無かった物(家にあるとして外した物)は「家にある」の印にする
--   - それ以外の品目(過ぎた日・作った予定の物、足したあとに料理の材料を直した物、手で足した物)は、手で足した品目として残す(量・単位・印もそのまま)
--   - 表は作り直さない(D1 は PRAGMA foreign_keys=OFF が効かず、親の表を作り直すと子の行が CASCADE で消えるため)。足すのは新しい表と列だけ
CREATE TABLE `shopping_marks` (
	`meal_plan_id` text NOT NULL,
	`ingredient_key` text NOT NULL,
	`state` text,
	`updated_at` integer NOT NULL,
	PRIMARY KEY(`meal_plan_id`, `ingredient_key`),
	FOREIGN KEY (`meal_plan_id`) REFERENCES `meal_plans`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
ALTER TABLE `shopping_items` ADD `state` text;--> statement-breakpoint
UPDATE `shopping_items` SET `state` = 'bought' WHERE `checked_at` IS NOT NULL;--> statement-breakpoint
-- 今日以降のまだ作っていない予定の材料の key(src/lib/shopping.ts の lineKey と同じ「名前 \x01 単位 \x01 量があれば n、無ければ x」)
CREATE TABLE `__open_portions` AS
SELECT DISTINCT
	p.`id` AS `plan_id`,
	p.`listed_at` IS NOT NULL AS `listed`,
	json_extract(j.value, '$.name') || char(1) || coalesce(json_extract(j.value, '$.unit'), '') || char(1) ||
		CASE WHEN json_extract(j.value, '$.amount') IS NULL THEN 'x' ELSE 'n' END AS `key`
FROM `meal_plans` p
JOIN `dishes` d ON d.`id` = p.`dish_id`
JOIN json_each(CASE WHEN json_valid(d.`ingredients`) THEN d.`ingredients` ELSE '[]' END) j
WHERE p.`planned_on` >= date('now', '+9 hours')
	AND p.`cook_log_id` IS NULL
	AND json_type(j.value) = 'object'
	AND json_type(j.value, '$.name') = 'text';
--> statement-breakpoint
-- 移せる品目と、その品目が当たる予定の材料
CREATE TABLE `__moved_items` AS
SELECT sp.`item_id`, sp.`meal_plan_id` AS `plan_id`, op.`key`, i.`checked_at`, i.`updated_at`
FROM `shopping_item_plans` sp
JOIN `shopping_items` i ON i.`id` = sp.`item_id`
JOIN `__open_portions` op ON op.`plan_id` = sp.`meal_plan_id`
	AND op.`key` = i.`text` || char(1) || coalesce(i.`unit`, '') || char(1) || CASE WHEN i.`amount` IS NULL THEN 'x' ELSE 'n' END;
--> statement-breakpoint
INSERT OR IGNORE INTO `shopping_marks` (`meal_plan_id`, `ingredient_key`, `state`, `updated_at`)
SELECT `plan_id`, `key`, 'bought', `updated_at` FROM `__moved_items` WHERE `checked_at` IS NOT NULL;
--> statement-breakpoint
INSERT OR IGNORE INTO `shopping_marks` (`meal_plan_id`, `ingredient_key`, `state`, `updated_at`)
SELECT op.`plan_id`, op.`key`, 'home', CAST(unixepoch('subsec') * 1000 AS INTEGER)
FROM `__open_portions` op
WHERE op.`listed`
	AND NOT EXISTS (SELECT 1 FROM `__moved_items` m WHERE m.`plan_id` = op.`plan_id` AND m.`key` = op.`key`);
--> statement-breakpoint
-- 結び付き(shopping_item_plans)は品目を消すと CASCADE で消える
DELETE FROM `shopping_items` WHERE `id` IN (SELECT `item_id` FROM `__moved_items`);--> statement-breakpoint
DROP TABLE `__moved_items`;--> statement-breakpoint
DROP TABLE `__open_portions`;
