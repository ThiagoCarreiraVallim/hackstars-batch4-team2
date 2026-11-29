CREATE TABLE "conciliacoes_km" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"veiculo_id" uuid NOT NULL,
	"competencia" date NOT NULL,
	"km_abastecido" integer,
	"km_rastreado" integer,
	"km_faturado" integer,
	"maior_desvio_pct" numeric(7, 1),
	"justificativa" text NOT NULL,
	"aprovado_por" text NOT NULL,
	"aprovado_em" timestamp with time zone NOT NULL,
	"simulado" boolean DEFAULT false NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "conciliacoes_km_veiculo_competencia_uq" UNIQUE("veiculo_id","competencia")
);
--> statement-breakpoint
ALTER TABLE "conciliacoes_km" ADD CONSTRAINT "conciliacoes_km_veiculo_id_veiculos_id_fk" FOREIGN KEY ("veiculo_id") REFERENCES "public"."veiculos"("id") ON DELETE no action ON UPDATE no action;