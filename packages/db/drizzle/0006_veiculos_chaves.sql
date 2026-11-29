CREATE TABLE "veiculos_chaves" (
	"chave" text PRIMARY KEY NOT NULL,
	"veiculo_id" uuid NOT NULL,
	"tipo" text NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "importacoes" ADD COLUMN "avisos" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "veiculos_chaves" ADD CONSTRAINT "veiculos_chaves_veiculo_id_veiculos_id_fk" FOREIGN KEY ("veiculo_id") REFERENCES "public"."veiculos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "veiculos_chaves_veiculo_idx" ON "veiculos_chaves" USING btree ("veiculo_id");