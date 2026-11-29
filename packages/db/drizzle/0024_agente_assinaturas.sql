CREATE TYPE "public"."resumo_tipo" AS ENUM('semanal_filial', 'mensal_diretoria', 'diario_bloqueios');--> statement-breakpoint
CREATE TABLE "agente_assinaturas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"usuario_id" uuid NOT NULL,
	"tipo" "resumo_tipo" NOT NULL,
	"ativo" boolean DEFAULT true NOT NULL,
	"horario" text NOT NULL,
	"dia" integer,
	"ultimo_envio_em" timestamp with time zone,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "agente_assinaturas_horario_ck" CHECK ("agente_assinaturas"."horario" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
	CONSTRAINT "agente_assinaturas_dia_ck" CHECK (("agente_assinaturas"."tipo" = 'diario_bloqueios' and "agente_assinaturas"."dia" is null)
        or ("agente_assinaturas"."tipo" = 'semanal_filial' and "agente_assinaturas"."dia" between 1 and 7)
        or ("agente_assinaturas"."tipo" = 'mensal_diretoria' and "agente_assinaturas"."dia" between 1 and 28))
);
--> statement-breakpoint
ALTER TABLE "agente_assinaturas" ADD CONSTRAINT "agente_assinaturas_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "agente_assinaturas_usuario_tipo_uq" ON "agente_assinaturas" USING btree ("usuario_id","tipo");--> statement-breakpoint
CREATE INDEX "agente_assinaturas_ativas_idx" ON "agente_assinaturas" USING btree ("tipo") WHERE "agente_assinaturas"."ativo";