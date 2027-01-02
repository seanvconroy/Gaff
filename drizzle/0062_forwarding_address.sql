ALTER TABLE "organisations" ADD COLUMN "forwarding_slug" text;--> statement-breakpoint
ALTER TABLE "organisations" ADD CONSTRAINT "organisations_forwardingSlug_unique" UNIQUE("forwarding_slug");