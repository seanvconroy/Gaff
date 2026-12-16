-- These two statements change rows, and the role that migrates is held to row-level security
-- like the app (ADR-0004): without this they would find no rows, and the NOT NULL below would fail.
SELECT set_config('app.rls_bypass', 'on', true);--> statement-breakpoint
-- Q83: a saved search is on a profile. One held by an email address alone is deleted (its owner saves it again, signed in).
DELETE FROM "saved_searches" WHERE "user_id" IS NULL;--> statement-breakpoint
-- Q83: emails are each search's own. A profile that had switched them all off keeps them off, search by search.
UPDATE "saved_searches" s SET "frequency" = 'off' FROM "renter_profiles" p WHERE p."user_id" = s."user_id" AND p."search_alerts" = false;--> statement-breakpoint
SELECT set_config('app.rls_bypass', '', true);--> statement-breakpoint
ALTER TABLE "saved_searches" DROP CONSTRAINT "saved_searches_one_holder";--> statement-breakpoint
DROP INDEX "saved_searches_email_key";--> statement-breakpoint
DROP INDEX "saved_searches_person_key";--> statement-breakpoint
ALTER TABLE "saved_searches" ALTER COLUMN "user_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "dev_outbox" ADD COLUMN "headers" jsonb;--> statement-breakpoint
ALTER TABLE "saved_searches" ADD COLUMN "known_home_refs" text[];--> statement-breakpoint
ALTER TABLE "saved_searches" ADD COLUMN "last_seen_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "saved_searches" ADD COLUMN "seen_before_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "saved_searches" ADD COLUMN "changed_at" timestamp with time zone;--> statement-breakpoint
CREATE UNIQUE INDEX "saved_searches_person_key" ON "saved_searches" USING btree ("user_id","search_key");--> statement-breakpoint
ALTER TABLE "renter_profiles" DROP COLUMN "search_alerts";