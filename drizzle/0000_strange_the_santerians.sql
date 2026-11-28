CREATE TABLE `contributions` (
	`city` text NOT NULL,
	`mission` text NOT NULL,
	`day` text NOT NULL,
	`token` text NOT NULL,
	PRIMARY KEY(`city`, `mission`, `day`, `token`)
);
