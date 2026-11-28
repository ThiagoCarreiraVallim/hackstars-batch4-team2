CREATE TYPE "public"."chamado_status" AS ENUM('aberto', 'em_andamento', 'aguardando', 'resolvido', 'cancelado');--> statement-breakpoint
CREATE TYPE "public"."contrato_tipo" AS ENUM('proprio', 'localiza', 'transamerica');--> statement-breakpoint
CREATE TYPE "public"."departamento_codigo" AS ENUM('servicos', 'comercial', 'pecas', 'administrativo');--> statement-breakpoint
CREATE TYPE "public"."documento_tipo" AS ENUM('crlv', 'ipva', 'licenciamento', 'seguro', 'fatura', 'nota_fiscal', 'outro');--> statement-breakpoint
CREATE TYPE "public"."manutencao_tipo" AS ENUM('preventiva', 'corretiva', 'revisao', 'pneus', 'sinistro');--> statement-breakpoint
CREATE TYPE "public"."multa_status" AS ENUM('recebida', 'condutor_identificado', 'em_recurso', 'paga', 'cancelada');--> statement-breakpoint
CREATE TYPE "public"."prioridade" AS ENUM('baixa', 'media', 'alta', 'critica');--> statement-breakpoint
CREATE TYPE "public"."veiculo_situacao" AS ENUM('ativo', 'manutencao', 'bloqueado', 'inativo');--> statement-breakpoint
CREATE TABLE "audit_log" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "audit_log_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"ocorrido_em" timestamp with time zone DEFAULT now() NOT NULL,
	"ator_id" text NOT NULL,
	"acao" text NOT NULL,
	"entidade" text NOT NULL,
	"entidade_id" text,
	"origem" text NOT NULL,
	"dados" jsonb
);
--> statement-breakpoint
CREATE TABLE "chamados" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"veiculo_id" uuid,
	"aberto_por" text NOT NULL,
	"canal" text NOT NULL,
	"categoria" text NOT NULL,
	"prioridade" "prioridade" DEFAULT 'media' NOT NULL,
	"status" "chamado_status" DEFAULT 'aberto' NOT NULL,
	"sla_horas" integer NOT NULL,
	"responsavel" text,
	"descricao" text NOT NULL,
	"aberto_em" timestamp with time zone DEFAULT now() NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "checklists" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"veiculo_id" uuid NOT NULL,
	"condutor_id" uuid NOT NULL,
	"realizado_em" timestamp with time zone NOT NULL,
	"km" integer NOT NULL,
	"itens" jsonb NOT NULL,
	"fotos" jsonb NOT NULL,
	"assinatura_url" text,
	"latitude" double precision,
	"longitude" double precision,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "condutores" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nome" text NOT NULL,
	"cpf" char(11) NOT NULL,
	"cnh" char(11) NOT NULL,
	"cnh_validade" date NOT NULL,
	"filial_id" uuid NOT NULL,
	"ativo" boolean DEFAULT true NOT NULL,
	"simulado" boolean DEFAULT false NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "condutores_cpf_unique" UNIQUE("cpf")
);
--> statement-breakpoint
CREATE TABLE "contratos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"veiculo_id" uuid NOT NULL,
	"tipo" "contrato_tipo" NOT NULL,
	"inicio" date NOT NULL,
	"fim" date,
	"valor_mensal" numeric(12, 2),
	"franquia_km_mensal" integer,
	"franquia_pneus" integer,
	"simulado" boolean DEFAULT false NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "departamentos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"codigo" "departamento_codigo" NOT NULL,
	"nome" text NOT NULL,
	CONSTRAINT "departamentos_codigo_unique" UNIQUE("codigo")
);
--> statement-breakpoint
CREATE TABLE "documentos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"veiculo_id" uuid,
	"tipo" "documento_tipo" NOT NULL,
	"descricao" text,
	"vencimento" date,
	"url" text NOT NULL,
	"sha256" char(64) NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "filiais" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nome" text NOT NULL,
	"cidade" text NOT NULL,
	"uf" char(2) DEFAULT 'MT' NOT NULL,
	"simulado" boolean DEFAULT false NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "manutencoes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"veiculo_id" uuid NOT NULL,
	"tipo" "manutencao_tipo" NOT NULL,
	"descricao" text NOT NULL,
	"prestador" text,
	"custo" numeric(12, 2) NOT NULL,
	"km" integer,
	"data" date NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "multas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"veiculo_id" uuid NOT NULL,
	"condutor_id" uuid,
	"data_infracao" timestamp with time zone NOT NULL,
	"codigo_infracao" text,
	"descricao" text NOT NULL,
	"valor" numeric(12, 2) NOT NULL,
	"prazo_recurso" date,
	"status" "multa_status" DEFAULT 'recebida' NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "veiculos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"placa" text NOT NULL,
	"marca" text NOT NULL,
	"modelo" text NOT NULL,
	"ano" integer NOT NULL,
	"filial_id" uuid NOT NULL,
	"departamento_id" uuid NOT NULL,
	"condutor_id" uuid,
	"situacao" "veiculo_situacao" DEFAULT 'ativo' NOT NULL,
	"km_atual" integer DEFAULT 0 NOT NULL,
	"simulado" boolean DEFAULT false NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "veiculos_placa_unique" UNIQUE("placa")
);
--> statement-breakpoint
ALTER TABLE "chamados" ADD CONSTRAINT "chamados_veiculo_id_veiculos_id_fk" FOREIGN KEY ("veiculo_id") REFERENCES "public"."veiculos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "checklists" ADD CONSTRAINT "checklists_veiculo_id_veiculos_id_fk" FOREIGN KEY ("veiculo_id") REFERENCES "public"."veiculos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "checklists" ADD CONSTRAINT "checklists_condutor_id_condutores_id_fk" FOREIGN KEY ("condutor_id") REFERENCES "public"."condutores"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "condutores" ADD CONSTRAINT "condutores_filial_id_filiais_id_fk" FOREIGN KEY ("filial_id") REFERENCES "public"."filiais"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contratos" ADD CONSTRAINT "contratos_veiculo_id_veiculos_id_fk" FOREIGN KEY ("veiculo_id") REFERENCES "public"."veiculos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documentos" ADD CONSTRAINT "documentos_veiculo_id_veiculos_id_fk" FOREIGN KEY ("veiculo_id") REFERENCES "public"."veiculos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "manutencoes" ADD CONSTRAINT "manutencoes_veiculo_id_veiculos_id_fk" FOREIGN KEY ("veiculo_id") REFERENCES "public"."veiculos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "multas" ADD CONSTRAINT "multas_veiculo_id_veiculos_id_fk" FOREIGN KEY ("veiculo_id") REFERENCES "public"."veiculos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "multas" ADD CONSTRAINT "multas_condutor_id_condutores_id_fk" FOREIGN KEY ("condutor_id") REFERENCES "public"."condutores"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "veiculos" ADD CONSTRAINT "veiculos_filial_id_filiais_id_fk" FOREIGN KEY ("filial_id") REFERENCES "public"."filiais"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "veiculos" ADD CONSTRAINT "veiculos_departamento_id_departamentos_id_fk" FOREIGN KEY ("departamento_id") REFERENCES "public"."departamentos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "veiculos" ADD CONSTRAINT "veiculos_condutor_id_condutores_id_fk" FOREIGN KEY ("condutor_id") REFERENCES "public"."condutores"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "audit_log_entidade_idx" ON "audit_log" USING btree ("entidade","entidade_id");--> statement-breakpoint
CREATE INDEX "audit_log_ocorrido_idx" ON "audit_log" USING btree ("ocorrido_em");--> statement-breakpoint
CREATE INDEX "checklists_veiculo_realizado_idx" ON "checklists" USING btree ("veiculo_id","realizado_em");--> statement-breakpoint
CREATE INDEX "contratos_veiculo_idx" ON "contratos" USING btree ("veiculo_id");--> statement-breakpoint
CREATE INDEX "veiculos_filial_idx" ON "veiculos" USING btree ("filial_id");