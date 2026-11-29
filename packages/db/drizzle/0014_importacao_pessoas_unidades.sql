ALTER TYPE "public"."importacao_fonte" ADD VALUE 'planilha_pessoas';--> statement-breakpoint
ALTER TYPE "public"."importacao_fonte" ADD VALUE 'planilha_unidades';--> statement-breakpoint
ALTER TYPE "public"."orcamento_categoria" ADD VALUE 'manutencao_frota';--> statement-breakpoint
ALTER TABLE "condutores" ADD COLUMN "departamento_id" uuid;--> statement-breakpoint
ALTER TABLE "condutores" ADD CONSTRAINT "condutores_departamento_id_departamentos_id_fk" FOREIGN KEY ("departamento_id") REFERENCES "public"."departamentos"("id") ON DELETE no action ON UPDATE no action;