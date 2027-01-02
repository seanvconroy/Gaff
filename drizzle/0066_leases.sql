CREATE TABLE "lease_files" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"lease_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"storage_key" text NOT NULL,
	"content_type" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "lease_files" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "lease_signers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"lease_id" uuid NOT NULL,
	"party" text NOT NULL,
	"member_id" uuid,
	"landlord_id" uuid,
	"user_id" text,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"position" integer NOT NULL,
	"provider_ref" text,
	"form" text,
	"signed_at" timestamp with time zone,
	"decision_id" uuid
);
--> statement-breakpoint
ALTER TABLE "lease_signers" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "leases" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"letting_id" uuid NOT NULL,
	"application_id" uuid NOT NULL,
	"status" text DEFAULT 'out' NOT NULL,
	"terms" jsonb NOT NULL,
	"last_rent_cents" integer,
	"last_rent_set_on" date,
	"last_ending" text,
	"document" jsonb,
	"document_hash" text,
	"provider" text NOT NULL,
	"provider_ref" text,
	"on_paper" boolean DEFAULT false NOT NULL,
	"sent_by" text NOT NULL,
	"signed_at" timestamp with time zone,
	"ended_at" timestamp with time zone,
	"payment_reference" text NOT NULL,
	"account_checked_at" timestamp with time zone,
	"said_paid_at" timestamp with time zone,
	"arrived_cents" integer DEFAULT 0 NOT NULL,
	"ask_again_on" date,
	"received_at" timestamp with time zone,
	"received_by" text,
	"refunded_at" timestamp with time zone,
	"contents" text,
	"runs" text,
	"last_registration" text,
	"notice_at" timestamp with time zone,
	"registered_at" timestamp with time zone,
	"advert_down_at" timestamp with time zone,
	"keys_at" timestamp with time zone,
	"delete_after" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "leases_paid_once_signed" CHECK ("leases"."received_at" is null or "leases"."signed_at" is not null),
	CONSTRAINT "leases_keys_once_paid" CHECK ("leases"."keys_at" is null or "leases"."received_at" is not null)
);
--> statement-breakpoint
ALTER TABLE "leases" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "own_leases" (
	"organisation_id" uuid PRIMARY KEY NOT NULL,
	"storage_key" text NOT NULL,
	"content_type" text NOT NULL,
	"provider" text NOT NULL,
	"provider_ref" text,
	"ready_at" timestamp with time zone,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "own_leases" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "price_index_months" (
	"month" text PRIMARY KEY NOT NULL,
	"value" real NOT NULL,
	"read_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "landlords" ADD COLUMN "address" text;--> statement-breakpoint
ALTER TABLE "landlords" ADD COLUMN "authority_key" text;--> statement-breakpoint
ALTER TABLE "landlords" ADD COLUMN "authority_type" text;--> statement-breakpoint
ALTER TABLE "landlords" ADD COLUMN "authority_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "organisations" ADD COLUMN "payment_account_changed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "organisations" ADD COLUMN "postal_address" text;--> statement-breakpoint
ALTER TABLE "lease_files" ADD CONSTRAINT "lease_files_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lease_files" ADD CONSTRAINT "lease_files_lease_id_leases_id_fk" FOREIGN KEY ("lease_id") REFERENCES "public"."leases"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lease_signers" ADD CONSTRAINT "lease_signers_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lease_signers" ADD CONSTRAINT "lease_signers_lease_id_leases_id_fk" FOREIGN KEY ("lease_id") REFERENCES "public"."leases"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lease_signers" ADD CONSTRAINT "lease_signers_member_id_household_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."household_members"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lease_signers" ADD CONSTRAINT "lease_signers_landlord_id_landlords_id_fk" FOREIGN KEY ("landlord_id") REFERENCES "public"."landlords"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lease_signers" ADD CONSTRAINT "lease_signers_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leases" ADD CONSTRAINT "leases_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leases" ADD CONSTRAINT "leases_letting_id_lettings_id_fk" FOREIGN KEY ("letting_id") REFERENCES "public"."lettings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leases" ADD CONSTRAINT "leases_application_id_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."applications"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leases" ADD CONSTRAINT "leases_sent_by_users_id_fk" FOREIGN KEY ("sent_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leases" ADD CONSTRAINT "leases_received_by_users_id_fk" FOREIGN KEY ("received_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "own_leases" ADD CONSTRAINT "own_leases_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "own_leases" ADD CONSTRAINT "own_leases_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "lease_files_once" ON "lease_files" USING btree ("lease_id","kind");--> statement-breakpoint
CREATE UNIQUE INDEX "lease_signers_position" ON "lease_signers" USING btree ("lease_id","position");--> statement-breakpoint
CREATE UNIQUE INDEX "leases_one_at_a_time" ON "leases" USING btree ("letting_id") WHERE "leases"."status" in ('out', 'signed');--> statement-breakpoint
CREATE INDEX "leases_application_idx" ON "leases" USING btree ("application_id");--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "lease_files" AS PERMISSIVE FOR ALL TO public USING (organisation_id = nullif(current_setting('app.org_id', true), '')::uuid or current_setting('app.rls_bypass', true) = 'on') WITH CHECK (organisation_id = nullif(current_setting('app.org_id', true), '')::uuid or current_setting('app.rls_bypass', true) = 'on');--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "lease_signers" AS PERMISSIVE FOR ALL TO public USING (organisation_id = nullif(current_setting('app.org_id', true), '')::uuid or current_setting('app.rls_bypass', true) = 'on') WITH CHECK (organisation_id = nullif(current_setting('app.org_id', true), '')::uuid or current_setting('app.rls_bypass', true) = 'on');--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "leases" AS PERMISSIVE FOR ALL TO public USING (organisation_id = nullif(current_setting('app.org_id', true), '')::uuid or current_setting('app.rls_bypass', true) = 'on') WITH CHECK (organisation_id = nullif(current_setting('app.org_id', true), '')::uuid or current_setting('app.rls_bypass', true) = 'on');--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "own_leases" AS PERMISSIVE FOR ALL TO public USING (organisation_id = nullif(current_setting('app.org_id', true), '')::uuid or current_setting('app.rls_bypass', true) = 'on') WITH CHECK (organisation_id = nullif(current_setting('app.org_id', true), '')::uuid or current_setting('app.rls_bypass', true) = 'on');