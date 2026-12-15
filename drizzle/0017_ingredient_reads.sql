CREATE TABLE `ingredient_reads` (
	`household_id` text PRIMARY KEY NOT NULL,
	`day` text NOT NULL,
	`day_count` integer NOT NULL,
	`minute_start` integer NOT NULL,
	`minute_count` integer NOT NULL,
	FOREIGN KEY (`household_id`) REFERENCES `households`(`id`) ON UPDATE no action ON DELETE cascade
);
