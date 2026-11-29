CREATE TYPE "public"."origem_preco" AS ENUM('rpa', 'manual');--> statement-breakpoint
CREATE TYPE "public"."selo_posto" AS ENUM('melhor_escolha', 'boa');--> statement-breakpoint
ALTER TABLE "postos" ADD COLUMN "distancia_km" numeric(8, 1);--> statement-breakpoint
ALTER TABLE "postos" ADD COLUMN "selo" "selo_posto";--> statement-breakpoint
ALTER TABLE "precos_postos" ADD COLUMN "origem" "origem_preco" DEFAULT 'rpa' NOT NULL;