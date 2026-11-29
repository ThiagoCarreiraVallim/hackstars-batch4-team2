CREATE TABLE "intervalos_revisao" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"marca" text NOT NULL,
	"modelo" text NOT NULL,
	"intervalo_km" integer NOT NULL,
	"atualizado_por" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "intervalos_revisao_marca_modelo_uq" UNIQUE("marca","modelo"),
	CONSTRAINT "intervalos_revisao_intervalo_km_ck" CHECK ("intervalos_revisao"."intervalo_km" BETWEEN 1000 AND 100000)
);
--> statement-breakpoint
CREATE TABLE "veiculo_condutores" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"veiculo_id" uuid NOT NULL,
	"condutor_id" uuid NOT NULL,
	"principal" boolean DEFAULT false NOT NULL,
	"vinculado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"vinculado_por" text NOT NULL,
	"simulado" boolean DEFAULT false NOT NULL,
	CONSTRAINT "veiculo_condutores_veiculo_condutor_uq" UNIQUE("veiculo_id","condutor_id")
);
--> statement-breakpoint
ALTER TABLE "documentos" ADD COLUMN "liberado_condutor" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "documentos" ADD COLUMN "liberado_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "documentos" ADD COLUMN "liberado_por" text;--> statement-breakpoint
ALTER TABLE "veiculo_condutores" ADD CONSTRAINT "veiculo_condutores_veiculo_id_veiculos_id_fk" FOREIGN KEY ("veiculo_id") REFERENCES "public"."veiculos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "veiculo_condutores" ADD CONSTRAINT "veiculo_condutores_condutor_id_condutores_id_fk" FOREIGN KEY ("condutor_id") REFERENCES "public"."condutores"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "veiculo_condutores_principal_uq" ON "veiculo_condutores" USING btree ("veiculo_id") WHERE "veiculo_condutores"."principal";--> statement-breakpoint
CREATE INDEX "veiculo_condutores_condutor_idx" ON "veiculo_condutores" USING btree ("condutor_id");--> statement-breakpoint
-- Backfill: o condutor fixo de cada veículo vira o vínculo principal (espelho de veiculos.condutor_id).
INSERT INTO "veiculo_condutores" ("veiculo_id", "condutor_id", "principal", "vinculado_por", "simulado")
SELECT "id", "condutor_id", true, 'migracao', "simulado" FROM "veiculos" WHERE "condutor_id" IS NOT NULL
ON CONFLICT DO NOTHING;
