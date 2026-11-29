CREATE TABLE "assistente_conversas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"usuario_id" uuid NOT NULL,
	"titulo" text NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "assistente_conversas_titulo_ck" CHECK (char_length("assistente_conversas"."titulo") between 1 and 60)
);
--> statement-breakpoint
ALTER TABLE "assistente_conversas" ADD CONSTRAINT "assistente_conversas_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "assistente_conversas_usuario_idx" ON "assistente_conversas" USING btree ("usuario_id","atualizado_em");