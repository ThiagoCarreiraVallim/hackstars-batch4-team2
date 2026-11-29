ALTER TYPE "public"."checklist_prazo_situacao" ADD VALUE 'recusado';--> statement-breakpoint
ALTER TABLE "checklists" ADD COLUMN "recusado_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "checklists" ADD COLUMN "recusado_por" text;--> statement-breakpoint
ALTER TABLE "checklists" ADD COLUMN "motivo_recusa" text;