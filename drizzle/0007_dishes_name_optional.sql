DROP INDEX `dishes_household_name_unique`;--> statement-breakpoint
CREATE UNIQUE INDEX `dishes_household_name_unique` ON `dishes` (`household_id`,`name`) WHERE "dishes"."name" <> '';