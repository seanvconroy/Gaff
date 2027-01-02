ALTER TABLE "applications" ADD COLUMN "confirmed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "applications" ADD COLUMN "asked_to_view_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "letter" jsonb;--> statement-breakpoint
ALTER TABLE "operator_questions" ADD COLUMN "topic" text;--> statement-breakpoint
ALTER TABLE "operator_questions" ADD COLUMN "answer" text;--> statement-breakpoint
ALTER TABLE "operator_questions" ADD COLUMN "shared" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "letting_facts" ADD COLUMN "topic" text;--> statement-breakpoint
ALTER TABLE "organisations" ADD COLUMN "answers_new_homes_since" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "organisations" ADD COLUMN "new_homes_offer_closed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "organisations" ADD COLUMN "website_sender" text;