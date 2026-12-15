-- Q74 (16 December 2026): "Duplex" is no longer a type of home. A duplex is an apartment on two
-- floors, so every home, type of home in a development, comparable rent and unfinished draft
-- that says "duplex" becomes an apartment. Row-level security is forced on these tables, so the
-- change is made as the system, for this transaction alone.
SELECT set_config('app.rls_bypass', 'on', true);--> statement-breakpoint
UPDATE "lettings" SET "property_type" = 'apartment' WHERE "property_type" = 'duplex';--> statement-breakpoint
UPDATE "unit_types" SET "property_type" = 'apartment' WHERE "property_type" = 'duplex';--> statement-breakpoint
UPDATE "rent_comparables" SET "property_type" = 'apartment' WHERE "property_type" = 'duplex';--> statement-breakpoint
UPDATE "letting_drafts" SET "answers" = jsonb_set("answers", '{propertyType}', '"apartment"') WHERE "answers" ->> 'propertyType' = 'duplex';--> statement-breakpoint
SELECT set_config('app.rls_bypass', '', true);
