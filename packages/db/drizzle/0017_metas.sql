CREATE TABLE "metas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"filial_id" uuid,
	"departamento_id" uuid,
	"competencia_inicio" date NOT NULL,
	"combustivel_litros_mes" numeric(10, 2) NOT NULL,
	"manutencao_reais_mes" numeric(12, 2) NOT NULL,
	"custo_km_reais" numeric(8, 2) NOT NULL,
	"checklist_em_dia_pct" integer DEFAULT 90 NOT NULL,
	"ativo" boolean DEFAULT true NOT NULL,
	"atualizado_por" text,
	"simulado" boolean DEFAULT false NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "metas_chave_uq" UNIQUE NULLS NOT DISTINCT("filial_id","departamento_id","competencia_inicio")
);
--> statement-breakpoint
ALTER TABLE "metas" ADD CONSTRAINT "metas_filial_id_filiais_id_fk" FOREIGN KEY ("filial_id") REFERENCES "public"."filiais"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "metas" ADD CONSTRAINT "metas_departamento_id_departamentos_id_fk" FOREIGN KEY ("departamento_id") REFERENCES "public"."departamentos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "metas_departamento_filial_idx" ON "metas" USING btree ("departamento_id","filial_id");