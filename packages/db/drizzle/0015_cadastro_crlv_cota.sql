ALTER TABLE "condutores" ALTER COLUMN "cnh" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "veiculos" ADD COLUMN "cota_litros_mes" numeric(10, 2);--> statement-breakpoint
ALTER TABLE "veiculos" ADD COLUMN "crlv_disponivel" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "veiculos" ADD COLUMN "crlv_validade" date;--> statement-breakpoint
ALTER TABLE "veiculos" ADD CONSTRAINT "veiculos_cota_litros_mes_ck" CHECK ("veiculos"."cota_litros_mes" IS NULL OR "veiculos"."cota_litros_mes" > 0);