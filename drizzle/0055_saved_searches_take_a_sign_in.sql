-- Q75: a saved search is on a profile. One held by an email address alone is deleted (its owner saves it again, signed in).
DELETE FROM "saved_searches" WHERE "user_id" IS NULL;--> statement-breakpoint
-- Q75: emails are each search's own. A profile that had switched them all off keeps them off, search by search.
UPDATE "saved_searches" s SET "frequency" = 'off' FROM "renter_profiles" p WHERE p."user_id" = s."user_id" AND p."search_alerts" = false;--> statement-breakpoint
ALTER TABLE "saved_searches" DROP CONSTRAINT "saved_searches_one_holder";--> statement-breakpoint
DROP INDEX "saved_searches_email_key";--> statement-breakpoint
DROP INDEX "saved_searches_person_key";--> statement-breakpoint
ALTER TABLE "saved_searches" ALTER COLUMN "user_id" SET NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "saved_searches_person_key" ON "saved_searches" USING btree ("user_id","search_key");--> statement-breakpoint
ALTER TABLE "renter_profiles" DROP COLUMN "search_alerts";--> statement-breakpoint
ALTER TABLE "saved_searches" DROP COLUMN "email";