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
ALTER TABLE "veiculo_condutores" ADD CONSTRAINT "veiculo_condutores_veiculo_id_veiculos_id_fk" FOREIGN KEY ("veiculo_id") REFERENCES "public"."veiculos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "veiculo_condutores" ADD CONSTRAINT "veiculo_condutores_condutor_id_condutores_id_fk" FOREIGN KEY ("condutor_id") REFERENCES "public"."condutores"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "veiculo_condutores_principal_uq" ON "veiculo_condutores" USING btree ("veiculo_id") WHERE "veiculo_condutores"."principal";--> statement-breakpoint
CREATE INDEX "veiculo_condutores_condutor_idx" ON "veiculo_condutores" USING btree ("condutor_id");--> statement-breakpoint
-- Backfill: o condutor fixo de cada veículo vira o vínculo principal (espelho de veiculos.condutor_id).
INSERT INTO "veiculo_condutores" ("veiculo_id", "condutor_id", "principal", "vinculado_por", "simulado")
SELECT "id", "condutor_id", true, 'migracao', "simulado" FROM "veiculos" WHERE "condutor_id" IS NOT NULL
ON CONFLICT DO NOTHING;--> statement-breakpoint
-- Backfill: a validade do CRLV passa a morar só no documento `crlv` mais recente do veículo
-- (documentos.vencimento). A validade informada no cadastro (#44) vale sobre a do documento.
UPDATE "documentos" AS d SET "vencimento" = v."crlv_validade", "atualizado_em" = now()
FROM "veiculos" AS v
WHERE v."crlv_validade" IS NOT NULL
  AND d."id" = (
    SELECT d2."id" FROM "documentos" AS d2
    WHERE d2."veiculo_id" = v."id" AND d2."tipo" = 'crlv'
    ORDER BY d2."atualizado_em" DESC LIMIT 1
  );--> statement-breakpoint
INSERT INTO "documentos" ("veiculo_id", "tipo", "vencimento", "simulado")
SELECT v."id", 'crlv', v."crlv_validade", v."simulado" FROM "veiculos" AS v
WHERE v."crlv_validade" IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM "documentos" AS d WHERE d."veiculo_id" = v."id" AND d."tipo" = 'crlv'
  );--> statement-breakpoint
ALTER TABLE "veiculos" DROP COLUMN "crlv_validade";
