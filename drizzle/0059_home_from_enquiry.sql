CREATE TABLE "household_members" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"application_id" uuid NOT NULL,
	"full_name" text NOT NULL,
	"email" text NOT NULL,
	"email_normalised" text NOT NULL,
	"phone" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"removed_at" timestamp with time zone,
	"personal_data_deleted_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "household_members" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "tenancy_signatures" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"tenancy_id" uuid NOT NULL,
	"member_id" uuid NOT NULL,
	"signed_name" text,
	"signed_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "tenancy_signatures" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP INDEX "checks_application_kind_idx";--> statement-breakpoint
ALTER TABLE "lettings" ALTER COLUMN "area" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "lettings" ALTER COLUMN "county" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "lettings" ALTER COLUMN "monthly_rent_cents" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "lettings" ALTER COLUMN "available_from" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "lettings" ALTER COLUMN "property_type" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "lettings" ALTER COLUMN "bedrooms" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "decisions" ALTER COLUMN "decided_by" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "inbound_emails" ADD COLUMN "sender_proven" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "lettings" ADD COLUMN "origin" text DEFAULT 'added' NOT NULL;--> statement-breakpoint
ALTER TABLE "lettings" ADD COLUMN "answering" text;--> statement-breakpoint
ALTER TABLE "lettings" ADD COLUMN "answering_changed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "organisations" ADD COLUMN "new_letting_since" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "decisions" ADD COLUMN "decided_by_landlord_id" uuid;--> statement-breakpoint
ALTER TABLE "checks" ADD COLUMN "member_id" uuid;--> statement-breakpoint
ALTER TABLE "household_members" ADD CONSTRAINT "household_members_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "household_members" ADD CONSTRAINT "household_members_application_id_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."applications"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenancy_signatures" ADD CONSTRAINT "tenancy_signatures_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenancy_signatures" ADD CONSTRAINT "tenancy_signatures_tenancy_id_tenancies_id_fk" FOREIGN KEY ("tenancy_id") REFERENCES "public"."tenancies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenancy_signatures" ADD CONSTRAINT "tenancy_signatures_member_id_household_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."household_members"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "household_members_application_email_idx" ON "household_members" USING btree ("application_id","email_normalised") WHERE "household_members"."removed_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "tenancy_signatures_one_each_idx" ON "tenancy_signatures" USING btree ("tenancy_id","member_id");--> statement-breakpoint
ALTER TABLE "decisions" ADD CONSTRAINT "decisions_decided_by_landlord_id_landlords_id_fk" FOREIGN KEY ("decided_by_landlord_id") REFERENCES "public"."landlords"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "checks" ADD CONSTRAINT "checks_member_id_household_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."household_members"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "checks_member_kind_idx" ON "checks" USING btree ("member_id","kind") WHERE "checks"."member_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "checks_application_kind_idx" ON "checks" USING btree ("application_id","kind") WHERE "checks"."member_id" is null;--> statement-breakpoint
ALTER TABLE "lettings" ADD CONSTRAINT "lettings_facts_unless_from_enquiry" CHECK (("lettings"."origin" = 'enquiry' and "lettings"."status" <> 'live') or num_nulls("lettings"."area", "lettings"."county", "lettings"."monthly_rent_cents", "lettings"."available_from", "lettings"."property_type", "lettings"."bedrooms") = 0);--> statement-breakpoint
ALTER TABLE "lettings" ADD CONSTRAINT "lettings_from_enquiry_not_listed" CHECK ("lettings"."origin" <> 'enquiry' or (not "lettings"."on_gaff" and "lettings"."status" <> 'live'));--> statement-breakpoint
ALTER TABLE "decisions" ADD CONSTRAINT "decisions_one_decider" CHECK (num_nonnulls("decisions"."decided_by", "decisions"."decided_by_landlord_id") = 1);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "household_members" AS PERMISSIVE FOR ALL TO public USING (organisation_id = nullif(current_setting('app.org_id', true), '')::uuid or current_setting('app.rls_bypass', true) = 'on') WITH CHECK (organisation_id = nullif(current_setting('app.org_id', true), '')::uuid or current_setting('app.rls_bypass', true) = 'on');--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "tenancy_signatures" AS PERMISSIVE FOR ALL TO public USING (organisation_id = nullif(current_setting('app.org_id', true), '')::uuid or current_setting('app.rls_bypass', true) = 'on') WITH CHECK (organisation_id = nullif(current_setting('app.org_id', true), '')::uuid or current_setting('app.rls_bypass', true) = 'on');