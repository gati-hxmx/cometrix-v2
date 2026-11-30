CREATE TABLE "usage_counts" (
	"day" date NOT NULL,
	"name" text NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "usage_counts_day_name_pk" PRIMARY KEY("day","name")
);
