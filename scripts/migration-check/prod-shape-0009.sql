INSERT INTO households (id, name, owner_member_id, created_at) VALUES ('hh_prod', '本番の形', 'm_p_a', 0);
INSERT INTO members (id, household_id, name, sort_order, created_at) VALUES ('m_p_a', 'hh_prod', 'A', 0, 0), ('m_p_b', 'hh_prod', 'B', 0, 1);
INSERT INTO dishes (id, household_id, name, servings, ingredients, memo, created_at) VALUES
 ('d_p_1', 'hh_prod', 'カレー', 4, '[{"name":"玉ねぎ","amount":2,"unit":"個"},{"name":"豚こま肉","amount":300,"unit":"g"},{"name":"塩","amount":null,"unit":"少々"}]', 'ルーは中辛', 1),
 ('d_p_2', 'hh_prod', '肉じゃが', 2, '[{"name":"玉ねぎ","amount":1,"unit":"個"},{"name":"じゃがいも","amount":3,"unit":"個"}]', NULL, 2),
 ('d_p_3', 'hh_prod', '鶏の照り焼き', 2, '[{"name":"鶏もも肉","amount":1,"unit":"枚"}]', NULL, 3),
 ('d_p_4', 'hh_prod', '', 2, '[]', NULL, 4);
INSERT INTO cook_logs (id, dish_id, cooked_on, comment, created_at) VALUES
 ('l_p_1', 'd_p_2', date('now', '+9 hours', '-5 day'), 'ほくほく', 1),
 ('l_p_2', 'd_p_1', date('now', '+9 hours', '-20 day'), NULL, 2);
INSERT INTO log_ratings (log_id, member_id, rating) VALUES ('l_p_1', 'm_p_a', 5), ('l_p_1', 'm_p_b', 4), ('l_p_2', 'm_p_a', 3);
INSERT INTO cook_log_cooks (log_id, member_id) VALUES ('l_p_1', 'm_p_a');
INSERT INTO meal_plans (id, household_id, dish_id, planned_on, servings, listed_at, cook_log_id, created_at) VALUES
 ('pA', 'hh_prod', 'd_p_1', date('now', '+9 hours', '+1 day'), 2, 100, NULL, 1),
 ('pB', 'hh_prod', 'd_p_2', date('now', '+9 hours', '+2 day'), 2, 100, NULL, 2),
 ('pC', 'hh_prod', 'd_p_3', date('now', '+9 hours', '+3 day'), 2, 100, NULL, 3),
 ('pD', 'hh_prod', 'd_p_1', date('now', '+9 hours', '-1 day'), 2, 100, NULL, 4),
 ('pE', 'hh_prod', 'd_p_2', date('now', '+9 hours', '-5 day'), 2, 100, 'l_p_1', 5),
 ('pF', 'hh_prod', 'd_p_1', date('now', '+9 hours', '+4 day'), 2, NULL, NULL, 6),
 ('pG', 'hh_prod', 'd_p_2', date('now', '+9 hours', '+1 day'), 2, 100, NULL, 7);
INSERT INTO shopping_items (id, household_id, text, amount, unit, checked_at, created_at, updated_at) VALUES
 ('s_p_01', 'hh_prod', '玉ねぎ', 2, '個', 500, 1, 500),
 ('s_p_02', 'hh_prod', '豚こま肉', 150, 'g', NULL, 2, 2),
 ('s_p_03', 'hh_prod', 'じゃがいも', 3, '個', NULL, 3, 3),
 ('s_p_04', 'hh_prod', '鶏むね肉', 2, '枚', NULL, 4, 4),
 ('s_p_05', 'hh_prod', '豚こま肉', 150, 'g', 600, 5, 600),
 ('s_p_06', 'hh_prod', 'じゃがいも', 3, '個', NULL, 6, 6),
 ('s_p_07', 'hh_prod', '玉ねぎ', 2, '個', NULL, 7, 7),
 ('s_p_08', 'hh_prod', '牛乳', NULL, NULL, NULL, 8, 8),
 ('s_p_09', 'hh_prod', '卵', NULL, NULL, 700, 9, 700);
INSERT INTO shopping_item_plans (item_id, meal_plan_id) VALUES
 ('s_p_01', 'pA'), ('s_p_01', 'pB'), ('s_p_02', 'pA'), ('s_p_03', 'pB'), ('s_p_04', 'pC'), ('s_p_05', 'pD'),
 ('s_p_06', 'pE'), ('s_p_07', 'pG'), ('s_p_07', 'pD');
