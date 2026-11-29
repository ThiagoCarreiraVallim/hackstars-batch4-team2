CREATE TYPE "public"."checklist_prazo_situacao" AS ENUM('no_prazo', 'em_aprovacao', 'aprovado_automatico', 'aprovado_gestor');--> statement-breakpoint
CREATE TABLE "checklist_avisos" (
	"id_evento" text PRIMARY KEY NOT NULL,
	"tipo" text NOT NULL,
	"veiculo_id" uuid NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "checklists" ADD COLUMN "prazo_situacao" "checklist_prazo_situacao" DEFAULT 'no_prazo' NOT NULL;--> statement-breakpoint
ALTER TABLE "checklists" ADD COLUMN "aprovacao_ate" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "checklists" ADD COLUMN "aprovado_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "checklists" ADD COLUMN "aprovado_por" text;--> statement-breakpoint
ALTER TABLE "checklist_avisos" ADD CONSTRAINT "checklist_avisos_veiculo_id_veiculos_id_fk" FOREIGN KEY ("veiculo_id") REFERENCES "public"."veiculos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "checklists_aprovacao_ate_idx" ON "checklists" USING btree ("aprovacao_ate") WHERE "checklists"."prazo_situacao" = 'em_aprovacao';