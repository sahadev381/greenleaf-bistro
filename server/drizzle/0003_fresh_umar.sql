ALTER TABLE "orders" ADD COLUMN "client_op_id" text;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_client_op_id_unique" UNIQUE("client_op_id");