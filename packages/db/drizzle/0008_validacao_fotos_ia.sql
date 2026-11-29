ALTER TYPE "public"."validacao_ia_situacao" ADD VALUE 'alerta' BEFORE 'recusada';--> statement-breakpoint
ALTER TABLE "checklist_fotos" ADD COLUMN "validacao_ia_detalhe" jsonb;--> statement-breakpoint
ALTER TABLE "checklist_fotos" ADD COLUMN "validacao_ia_tentativas" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "checklist_fotos" ADD COLUMN "validacao_ia_proxima_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "checklist_fotos" ADD COLUMN "validacao_ia_processando_desde" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "checklist_fotos_validacao_fila_idx" ON "checklist_fotos" USING btree ("validacao_ia_proxima_em") WHERE "checklist_fotos"."validacao_ia" = 'pendente';