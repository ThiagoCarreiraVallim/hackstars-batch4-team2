CREATE TABLE "visoes_salvas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"usuario_id" uuid NOT NULL,
	"nome" text NOT NULL,
	"config" jsonb NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "visoes_salvas_nome_ck" CHECK (char_length("visoes_salvas"."nome") between 1 and 60)
);
--> statement-breakpoint
ALTER TABLE "visoes_salvas" ADD CONSTRAINT "visoes_salvas_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "visoes_salvas_usuario_nome_uq" ON "visoes_salvas" USING btree ("usuario_id",lower("nome"));--> statement-breakpoint
CREATE INDEX "visoes_salvas_usuario_idx" ON "visoes_salvas" USING btree ("usuario_id");