CREATE TABLE "cbms_jobs" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"invoice_id" text NOT NULL,
	"status" text DEFAULT 'local_ready' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"next_attempt_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_error" text,
	"payload" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cbms_jobs_invoice_id_unique" UNIQUE("invoice_id")
);
--> statement-breakpoint
CREATE TABLE "guest_kyc" (
	"id" text PRIMARY KEY NOT NULL,
	"branch_id" text DEFAULT 'BR_MAIN' NOT NULL,
	"reservation_id" text,
	"guest_name" text NOT NULL,
	"encrypted_payload" text NOT NULL,
	"encryption_version" integer DEFAULT 1 NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "kyc_access_log" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"actor_id" uuid,
	"action" text NOT NULL,
	"record_id" text,
	"reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "cbms_jobs" ADD CONSTRAINT "cbms_jobs_invoice_id_invoices_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoices"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "guest_kyc" ADD CONSTRAINT "guest_kyc_created_by_staff_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kyc_access_log" ADD CONSTRAINT "kyc_access_log_actor_id_staff_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "cbms_status_next_idx" ON "cbms_jobs" USING btree ("status","next_attempt_at");--> statement-breakpoint
CREATE INDEX "guest_kyc_expires_idx" ON "guest_kyc" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "kyc_access_created_idx" ON "kyc_access_log" USING btree ("created_at");