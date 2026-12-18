INSERT INTO tags (id, household_id, kind, name, key) VALUES
	('t_custom_spicy', 'hh_demo', 'reaction', 'ちょっと辛い', NULL),
	('t_custom_meh', 'hh_prod', 'reaction', '微妙', NULL);
INSERT INTO log_reactions (log_id, member_id, tag_id) VALUES
	('l_demo_01', 'm_demo_1', (SELECT id FROM tags WHERE household_id = 'hh_demo' AND key = 'repeat')),
	('l_demo_01', 'm_demo_1', (SELECT id FROM tags WHERE household_id = 'hh_demo' AND key = 'best')),
	('l_demo_01', 'm_demo_1', (SELECT id FROM tags WHERE household_id = 'hh_demo' AND key = 'failed')),
	('l_demo_01', 'm_demo_2', (SELECT id FROM tags WHERE household_id = 'hh_demo' AND key = 'dislike')),
	('l_demo_01', 'm_demo_2', (SELECT id FROM tags WHERE household_id = 'hh_demo' AND key = 'soso')),
	('l_demo_02', 'm_demo_1', (SELECT id FROM tags WHERE household_id = 'hh_demo' AND key = 'repeat')),
	('l_demo_02', 'm_demo_1', 't_custom_spicy'),
	('l_demo_02', 'm_demo_2', (SELECT id FROM tags WHERE household_id = 'hh_demo' AND key = 'dislike')),
	('l_p_1', 'm_p_a', (SELECT id FROM tags WHERE household_id = 'hh_prod' AND key = 'soso')),
	('l_p_1', 'm_p_a', (SELECT id FROM tags WHERE household_id = 'hh_prod' AND key = 'dislike')),
	('l_p_1', 'm_p_a', 't_custom_meh');
