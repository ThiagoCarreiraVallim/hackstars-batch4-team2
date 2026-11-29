CREATE TYPE "public"."emprestimo_situacao" AS ENUM('solicitado', 'recusado', 'saida_pendente', 'emprestado', 'devolucao_pendente', 'devolvido', 'cancelado');--> statement-breakpoint
CREATE TABLE "emprestimos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"numero" integer GENERATED ALWAYS AS IDENTITY (sequence name "emprestimos_numero_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"veiculo_id" uuid NOT NULL,
	"filial_id" uuid NOT NULL,
	"departamento_origem_id" uuid NOT NULL,
	"filial_destino_id" uuid NOT NULL,
	"departamento_destino_id" uuid NOT NULL,
	"solicitado_por" uuid,
	"condutor_id" uuid NOT NULL,
	"dias" integer NOT NULL,
	"motivo" text NOT NULL,
	"situacao" "emprestimo_situacao" DEFAULT 'solicitado' NOT NULL,
	"autorizado_por" text,
	"autorizado_em" timestamp with time zone,
	"motivo_recusa" text,
	"saida_executor_id" uuid,
	"saida_designado_por" text,
	"saida_checklist_id" uuid,
	"saida_km" integer,
	"saida_nivel_combustivel" "nivel_combustivel",
	"saida_problemas" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"saida_em" timestamp with time zone,
	"devolucao_prevista_em" timestamp with time zone,
	"devolucao_executor_id" uuid,
	"devolucao_designado_por" text,
	"devolucao_checklist_id" uuid,
	"devolucao_km" integer,
	"devolucao_nivel_combustivel" "nivel_combustivel",
	"devolucao_problemas" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"devolvido_em" timestamp with time zone,
	"km_rodados" integer,
	"problemas_novos" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"posse_id" uuid,
	"simulado" boolean DEFAULT false NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "emprestimos_numero_unique" UNIQUE("numero"),
	CONSTRAINT "emprestimos_dias_ck" CHECK ("emprestimos"."dias" BETWEEN 1 AND 365)
);
--> statement-breakpoint
CREATE TABLE "emprestimos_historico" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"emprestimo_id" uuid NOT NULL,
	"ocorrido_em" timestamp with time zone DEFAULT now() NOT NULL,
	"ator_id" text NOT NULL,
	"situacao" "emprestimo_situacao" NOT NULL,
	"texto" text NOT NULL,
	"simulado" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
ALTER TABLE "emprestimos" ADD CONSTRAINT "emprestimos_veiculo_id_veiculos_id_fk" FOREIGN KEY ("veiculo_id") REFERENCES "public"."veiculos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "emprestimos" ADD CONSTRAINT "emprestimos_filial_id_filiais_id_fk" FOREIGN KEY ("filial_id") REFERENCES "public"."filiais"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "emprestimos" ADD CONSTRAINT "emprestimos_departamento_origem_id_departamentos_id_fk" FOREIGN KEY ("departamento_origem_id") REFERENCES "public"."departamentos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "emprestimos" ADD CONSTRAINT "emprestimos_filial_destino_id_filiais_id_fk" FOREIGN KEY ("filial_destino_id") REFERENCES "public"."filiais"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "emprestimos" ADD CONSTRAINT "emprestimos_departamento_destino_id_departamentos_id_fk" FOREIGN KEY ("departamento_destino_id") REFERENCES "public"."departamentos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "emprestimos" ADD CONSTRAINT "emprestimos_solicitado_por_usuarios_id_fk" FOREIGN KEY ("solicitado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "emprestimos" ADD CONSTRAINT "emprestimos_condutor_id_condutores_id_fk" FOREIGN KEY ("condutor_id") REFERENCES "public"."condutores"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "emprestimos" ADD CONSTRAINT "emprestimos_saida_executor_id_condutores_id_fk" FOREIGN KEY ("saida_executor_id") REFERENCES "public"."condutores"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "emprestimos" ADD CONSTRAINT "emprestimos_saida_checklist_id_checklists_id_fk" FOREIGN KEY ("saida_checklist_id") REFERENCES "public"."checklists"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "emprestimos" ADD CONSTRAINT "emprestimos_devolucao_executor_id_condutores_id_fk" FOREIGN KEY ("devolucao_executor_id") REFERENCES "public"."condutores"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "emprestimos" ADD CONSTRAINT "emprestimos_devolucao_checklist_id_checklists_id_fk" FOREIGN KEY ("devolucao_checklist_id") REFERENCES "public"."checklists"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "emprestimos" ADD CONSTRAINT "emprestimos_posse_id_posses_veiculo_id_fk" FOREIGN KEY ("posse_id") REFERENCES "public"."posses_veiculo"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "emprestimos_historico" ADD CONSTRAINT "emprestimos_historico_emprestimo_id_emprestimos_id_fk" FOREIGN KEY ("emprestimo_id") REFERENCES "public"."emprestimos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "emprestimos_veiculo_ativo_uq" ON "emprestimos" USING btree ("veiculo_id") WHERE "emprestimos"."situacao" IN ('solicitado', 'saida_pendente', 'emprestado', 'devolucao_pendente');--> statement-breakpoint
CREATE INDEX "emprestimos_situacao_idx" ON "emprestimos" USING btree ("situacao");--> statement-breakpoint
CREATE INDEX "emprestimos_origem_idx" ON "emprestimos" USING btree ("filial_id","departamento_origem_id");--> statement-breakpoint
CREATE INDEX "emprestimos_destino_idx" ON "emprestimos" USING btree ("filial_destino_id","departamento_destino_id");--> statement-breakpoint
CREATE INDEX "emprestimos_historico_emprestimo_idx" ON "emprestimos_historico" USING btree ("emprestimo_id","ocorrido_em");