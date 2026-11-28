CREATE TYPE "public"."abastecimento_status" AS ENUM('aprovado', 'recusado');--> statement-breakpoint
CREATE TYPE "public"."atendimento_situacao" AS ENUM('aberto', 'em_andamento', 'encaminhado', 'resolvido');--> statement-breakpoint
CREATE TYPE "public"."cartao_acao" AS ENUM('bloquear', 'liberar');--> statement-breakpoint
CREATE TYPE "public"."cartao_status" AS ENUM('liberado', 'bloqueado');--> statement-breakpoint
CREATE TYPE "public"."checklist_categoria" AS ENUM('obrigatorio', 'situacional');--> statement-breakpoint
CREATE TYPE "public"."checklist_item_tipo" AS ENUM('ok_nok', 'sim_nao', 'texto', 'numero', 'nivel', 'foto', 'assinatura');--> statement-breakpoint
CREATE TYPE "public"."combustivel" AS ENUM('gasolina', 'etanol', 'diesel', 'flex');--> statement-breakpoint
CREATE TYPE "public"."empresa_codigo" AS ENUM('amazonia', 'araguaia', 'tratormaq');--> statement-breakpoint
CREATE TYPE "public"."fechamento_situacao" AS ENUM('coletando', 'em_revisao', 'pronto', 'assinado', 'enviado');--> statement-breakpoint
CREATE TYPE "public"."importacao_fonte" AS ENUM('prime', 'mobi7', 'sigasul', 'localiza', 'transamerica', 'multas', 'outro', 'planilha_frota', 'planilha_orcamento');--> statement-breakpoint
CREATE TYPE "public"."importacao_situacao" AS ENUM('recebida', 'validada', 'importada', 'falhou');--> statement-breakpoint
CREATE TYPE "public"."km_fonte" AS ENUM('texto', 'foto', 'checklist', 'abastecimento', 'rastreador', 'manual');--> statement-breakpoint
CREATE TYPE "public"."nivel_combustivel" AS ENUM('R', '1/4', '1/2', '3/4', 'C');--> statement-breakpoint
CREATE TYPE "public"."orcamento_categoria" AS ENUM('combustivel_gasolina', 'combustivel_etanol', 'combustivel_diesel', 'oleo_lubrificantes', 'arla', 'locacao_automovel', 'locacao_caminhao', 'locacao_manutencao_multa', 'rastreador');--> statement-breakpoint
CREATE TYPE "public"."orcamento_origem" AS ENUM('cartao_prime', 'financeiro_local', 'locadora');--> statement-breakpoint
CREATE TYPE "public"."ordem_servico_situacao" AS ENUM('aberta', 'em_execucao', 'aguardando_peca', 'concluida', 'cancelada');--> statement-breakpoint
CREATE TYPE "public"."ordem_servico_tipo" AS ENUM('manutencao', 'servico_cliente', 'vistoria', 'outro');--> statement-breakpoint
CREATE TYPE "public"."origem" AS ENUM('whatsapp', 'formulario', 'web', 'pwa', 'prime', 'importacao', 'sistema');--> statement-breakpoint
CREATE TYPE "public"."papel" AS ENUM('condutor', 'gestor_filial', 'gestao_frota', 'diretoria', 'financeiro', 'prestador', 'admin_ti');--> statement-breakpoint
CREATE TYPE "public"."regra_escopo" AS ENUM('geral', 'filial', 'veiculo');--> statement-breakpoint
CREATE TYPE "public"."revisao_situacao" AS ENUM('pendente', 'aprovado', 'recusado');--> statement-breakpoint
CREATE TYPE "public"."subunidade_tipo" AS ENUM('regional', 'filial', 'departamento', 'centro_custo', 'outro');--> statement-breakpoint
CREATE TYPE "public"."utilizacao_tipo" AS ENUM('saida', 'retorno');--> statement-breakpoint
CREATE TYPE "public"."validacao_ia_situacao" AS ENUM('pendente', 'aprovada', 'recusada');--> statement-breakpoint
CREATE TYPE "public"."veiculo_tipo" AS ENUM('carro', 'caminhonete', 'caminhao', 'moto');--> statement-breakpoint
CREATE TYPE "public"."veiculo_uso" AS ENUM('individual', 'coletivo');--> statement-breakpoint
ALTER TYPE "public"."contrato_tipo" ADD VALUE 'locacao_americas';--> statement-breakpoint
ALTER TYPE "public"."departamento_codigo" ADD VALUE 'oficina';--> statement-breakpoint
ALTER TYPE "public"."departamento_codigo" ADD VALUE 'corporativo';--> statement-breakpoint
ALTER TYPE "public"."departamento_codigo" ADD VALUE 'estoque';--> statement-breakpoint
ALTER TYPE "public"."departamento_codigo" ADD VALUE 'consorcio';--> statement-breakpoint
ALTER TYPE "public"."documento_tipo" ADD VALUE 'cnh';--> statement-breakpoint
ALTER TYPE "public"."veiculo_situacao" ADD VALUE 'sinistrado';--> statement-breakpoint
CREATE TABLE "abastecimentos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"veiculo_id" uuid NOT NULL,
	"condutor_id" uuid,
	"ocorrido_em" timestamp with time zone NOT NULL,
	"posto" text NOT NULL,
	"cidade" text,
	"litros" numeric(10, 2) NOT NULL,
	"valor" numeric(12, 2) NOT NULL,
	"km" integer,
	"combustivel" "combustivel" NOT NULL,
	"status" "abastecimento_status" DEFAULT 'aprovado' NOT NULL,
	"motivo_recusa" text,
	"codigo_bloqueio" text,
	"mensagem_prime" text,
	"cartao_final" char(4),
	"transacao_prime_id" text,
	"origem" "origem" DEFAULT 'prime' NOT NULL,
	"importacao_id" uuid,
	"simulado" boolean DEFAULT false NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "abastecimentos_transacaoPrimeId_unique" UNIQUE("transacao_prime_id")
);
--> statement-breakpoint
CREATE TABLE "atendimentos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"codigo" text NOT NULL,
	"pessoa_id" uuid NOT NULL,
	"veiculo_id" uuid,
	"canal" "origem" DEFAULT 'whatsapp' NOT NULL,
	"situacao" "atendimento_situacao" DEFAULT 'aberto' NOT NULL,
	"assunto" text,
	"categoria" text,
	"prioridade" "prioridade" DEFAULT 'media' NOT NULL,
	"resumo" text,
	"responsavel" text,
	"id_mensagem" text,
	"aberto_em" timestamp with time zone DEFAULT now() NOT NULL,
	"encerrado_em" timestamp with time zone,
	"simulado" boolean DEFAULT false NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "atendimentos_codigo_unique" UNIQUE("codigo"),
	CONSTRAINT "atendimentos_idMensagem_unique" UNIQUE("id_mensagem")
);
--> statement-breakpoint
CREATE TABLE "checklist_blocos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"modelo_id" uuid NOT NULL,
	"titulo" text NOT NULL,
	"ordem" integer NOT NULL,
	"ativo" boolean DEFAULT true NOT NULL,
	"simulado" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "checklist_fotos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"checklist_id" uuid NOT NULL,
	"foto_exigida_id" uuid,
	"posicao" text NOT NULL,
	"chave" text NOT NULL,
	"sha256" char(64) NOT NULL,
	"mimetype" text DEFAULT 'image/jpeg' NOT NULL,
	"tamanho_bytes" integer,
	"capturada_em" timestamp with time zone NOT NULL,
	"latitude" double precision,
	"longitude" double precision,
	"validacao_ia" "validacao_ia_situacao" DEFAULT 'pendente' NOT NULL,
	"validacao_ia_motivo" text,
	"validacao_ia_em" timestamp with time zone,
	"revisao" "revisao_situacao" DEFAULT 'pendente' NOT NULL,
	"revisado_por" text,
	"revisado_em" timestamp with time zone,
	"revisao_observacao" text,
	"simulado" boolean DEFAULT false NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "checklist_fotos_exigidas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"modelo_id" uuid NOT NULL,
	"posicao" text NOT NULL,
	"rotulo" text NOT NULL,
	"instrucao" text NOT NULL,
	"fotos_modelo" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"obrigatoria" boolean DEFAULT true NOT NULL,
	"ordem" integer NOT NULL,
	"ativo" boolean DEFAULT true NOT NULL,
	"simulado" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "checklist_itens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"bloco_id" uuid NOT NULL,
	"codigo" text NOT NULL,
	"rotulo" text NOT NULL,
	"tipo" "checklist_item_tipo" DEFAULT 'ok_nok' NOT NULL,
	"obrigatorio" boolean DEFAULT false NOT NULL,
	"opcoes" jsonb,
	"ordem" integer NOT NULL,
	"ativo" boolean DEFAULT true NOT NULL,
	"simulado" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "checklist_modelos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"codigo" text NOT NULL,
	"nome" text NOT NULL,
	"descricao" text,
	"categoria" "checklist_categoria" NOT NULL,
	"obrigatorio" boolean DEFAULT true NOT NULL,
	"periodicidade_dias" integer,
	"tolerancia_horas" integer DEFAULT 0 NOT NULL,
	"versao" integer DEFAULT 1 NOT NULL,
	"ativo" boolean DEFAULT true NOT NULL,
	"regras" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"atualizado_por" text,
	"simulado" boolean DEFAULT false NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "checklist_modelos_codigo_versao_uq" UNIQUE("codigo","versao")
);
--> statement-breakpoint
CREATE TABLE "comprovantes_abastecimento" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"veiculo_id" uuid NOT NULL,
	"condutor_id" uuid NOT NULL,
	"abastecimento_id" uuid,
	"observacao" text NOT NULL,
	"litros" numeric(10, 2),
	"valor" numeric(12, 2),
	"km" integer,
	"foto_chave" text,
	"foto_sha256" char(64),
	"foto_mimetype" text,
	"registrado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"origem" "origem" DEFAULT 'web' NOT NULL,
	"id_mensagem" text,
	"atendimento_id" uuid,
	"revisao" "revisao_situacao" DEFAULT 'pendente' NOT NULL,
	"revisado_por" text,
	"revisado_em" timestamp with time zone,
	"revisao_observacao" text,
	"simulado" boolean DEFAULT false NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "comprovantes_abastecimento_idMensagem_unique" UNIQUE("id_mensagem")
);
--> statement-breakpoint
CREATE TABLE "danos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"veiculo_id" uuid NOT NULL,
	"checklist_id" uuid,
	"checklist_foto_id" uuid,
	"posse_id" uuid,
	"condutor_id" uuid,
	"posicao" text,
	"descricao" text NOT NULL,
	"sugerido_por_ia" boolean DEFAULT false NOT NULL,
	"visto_em" timestamp with time zone NOT NULL,
	"revisao" "revisao_situacao" DEFAULT 'pendente' NOT NULL,
	"revisado_por" text,
	"revisado_em" timestamp with time zone,
	"revisao_observacao" text,
	"simulado" boolean DEFAULT false NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "empresas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"codigo" "empresa_codigo" NOT NULL,
	"nome" text NOT NULL,
	"simulado" boolean DEFAULT false NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "empresas_codigo_unique" UNIQUE("codigo")
);
--> statement-breakpoint
CREATE TABLE "eventos_cartao" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"veiculo_id" uuid NOT NULL,
	"acao" "cartao_acao" NOT NULL,
	"motivo" text NOT NULL,
	"origem" "origem" DEFAULT 'sistema' NOT NULL,
	"executado_por" text NOT NULL,
	"executado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"sucesso" boolean NOT NULL,
	"resposta_prime" jsonb,
	"simulado" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fechamentos_mensais" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"competencia" date NOT NULL,
	"filial_id" uuid NOT NULL,
	"situacao" "fechamento_situacao" DEFAULT 'coletando' NOT NULL,
	"total_faturas" numeric(12, 2),
	"total_notas" numeric(12, 2),
	"total_prime" numeric(12, 2),
	"divergencias" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"pdf_chave" text,
	"pdf_sha256" char(64),
	"assinado_por" text,
	"assinado_em" timestamp with time zone,
	"enviado_em" timestamp with time zone,
	"simulado" boolean DEFAULT false NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fechamentos_competencia_filial_uq" UNIQUE("competencia","filial_id")
);
--> statement-breakpoint
CREATE TABLE "importacoes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"fonte" "importacao_fonte" NOT NULL,
	"situacao" "importacao_situacao" DEFAULT 'recebida' NOT NULL,
	"arquivo_nome" text NOT NULL,
	"arquivo_chave" text,
	"sha256" char(64) NOT NULL,
	"competencia" date,
	"linhas_total" integer DEFAULT 0 NOT NULL,
	"linhas_validas" integer DEFAULT 0 NOT NULL,
	"linhas_erro" integer DEFAULT 0 NOT NULL,
	"linhas_duplicadas" integer DEFAULT 0 NOT NULL,
	"erros" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"mapeamento" jsonb,
	"enviado_por" text NOT NULL,
	"simulado" boolean DEFAULT false NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "liberacoes_abastecimento" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"veiculo_id" uuid NOT NULL,
	"condutor_id" uuid,
	"litros_max" numeric(10, 2),
	"valida_ate" timestamp with time zone NOT NULL,
	"motivo" text NOT NULL,
	"solicitada_em" timestamp with time zone DEFAULT now() NOT NULL,
	"origem" "origem" DEFAULT 'web' NOT NULL,
	"id_mensagem" text,
	"atendimento_id" uuid,
	"revisao" "revisao_situacao" DEFAULT 'pendente' NOT NULL,
	"revisado_por" text,
	"revisado_em" timestamp with time zone,
	"revisao_observacao" text,
	"simulado" boolean DEFAULT false NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "liberacoes_abastecimento_idMensagem_unique" UNIQUE("id_mensagem")
);
--> statement-breakpoint
CREATE TABLE "mapeamentos_importacao" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"fonte" "importacao_fonte" NOT NULL,
	"colunas" jsonb NOT NULL,
	"atualizado_por" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mapeamentos_importacao_fonte_unique" UNIQUE("fonte")
);
--> statement-breakpoint
CREATE TABLE "orcamentos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid,
	"filial_id" uuid NOT NULL,
	"centro_custo_id" uuid NOT NULL,
	"categoria" "orcamento_categoria" NOT NULL,
	"origem" "orcamento_origem" NOT NULL,
	"competencia" date NOT NULL,
	"previsto" numeric(12, 2) DEFAULT 0 NOT NULL,
	"realizado" numeric(12, 2),
	"importacao_id" uuid,
	"atualizado_por" text,
	"simulado" boolean DEFAULT false NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "orcamentos_linha_uq" UNIQUE("filial_id","centro_custo_id","categoria","origem","competencia")
);
--> statement-breakpoint
CREATE TABLE "ordens_servico" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"codigo" text NOT NULL,
	"tipo" "ordem_servico_tipo" NOT NULL,
	"situacao" "ordem_servico_situacao" DEFAULT 'aberta' NOT NULL,
	"prioridade" "prioridade" DEFAULT 'media' NOT NULL,
	"veiculo_id" uuid,
	"filial_id" uuid,
	"chamado_id" uuid,
	"atendimento_id" uuid,
	"titulo" text NOT NULL,
	"descricao" text,
	"prestador" text,
	"responsavel" text,
	"km" integer,
	"km_faturado" integer,
	"valor_previsto" numeric(12, 2),
	"valor_final" numeric(12, 2),
	"aberta_em" timestamp with time zone DEFAULT now() NOT NULL,
	"prazo" date,
	"concluida_em" timestamp with time zone,
	"criado_por" text NOT NULL,
	"simulado" boolean DEFAULT false NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ordens_servico_codigo_unique" UNIQUE("codigo")
);
--> statement-breakpoint
CREATE TABLE "posses_veiculo" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"veiculo_id" uuid NOT NULL,
	"condutor_id" uuid NOT NULL,
	"inicio" timestamp with time zone NOT NULL,
	"fim" timestamp with time zone,
	"km_inicio" integer,
	"km_fim" integer,
	"termo_chave" text,
	"termo_sha256" char(64),
	"simulado" boolean DEFAULT false NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rastreamentos_km" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"veiculo_id" uuid NOT NULL,
	"data" date NOT NULL,
	"km_rodado" integer NOT NULL,
	"fonte" "importacao_fonte" NOT NULL,
	"importacao_id" uuid,
	"simulado" boolean DEFAULT false NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "rastreamentos_km_veiculo_data_fonte_uq" UNIQUE("veiculo_id","data","fonte")
);
--> statement-breakpoint
CREATE TABLE "registros_km" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"veiculo_id" uuid NOT NULL,
	"condutor_id" uuid,
	"km" integer NOT NULL,
	"fonte" "km_fonte" NOT NULL,
	"foto_chave" text,
	"foto_sha256" char(64),
	"registrado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"origem" "origem" DEFAULT 'web' NOT NULL,
	"id_mensagem" text,
	"atendimento_id" uuid,
	"revisao" "revisao_situacao" DEFAULT 'pendente' NOT NULL,
	"revisado_por" text,
	"revisado_em" timestamp with time zone,
	"revisao_observacao" text,
	"simulado" boolean DEFAULT false NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "registros_km_idMensagem_unique" UNIQUE("id_mensagem")
);
--> statement-breakpoint
CREATE TABLE "regras_abastecimento" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"escopo" "regra_escopo" DEFAULT 'geral' NOT NULL,
	"filial_id" uuid,
	"veiculo_id" uuid,
	"hora_inicio" time DEFAULT '05:00' NOT NULL,
	"hora_fim" time DEFAULT '21:00' NOT NULL,
	"fuso_horario" text DEFAULT 'America/Cuiaba' NOT NULL,
	"intervalo_minimo_min" integer DEFAULT 120 NOT NULL,
	"max_por_dia" integer DEFAULT 3 NOT NULL,
	"faixas_km_l" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"ativo" boolean DEFAULT true NOT NULL,
	"versao" integer DEFAULT 1 NOT NULL,
	"atualizado_por" text,
	"simulado" boolean DEFAULT false NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "revisoes_programadas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"veiculo_id" uuid NOT NULL,
	"descricao" text NOT NULL,
	"km_previsto" integer,
	"data_prevista" date,
	"realizada" boolean DEFAULT false NOT NULL,
	"manutencao_id" uuid,
	"simulado" boolean DEFAULT false NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "subunidades" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tipo" "subunidade_tipo" NOT NULL,
	"codigo" text NOT NULL,
	"nome" text NOT NULL,
	"pai_id" uuid,
	"filial_id" uuid,
	"ativo" boolean DEFAULT true NOT NULL,
	"simulado" boolean DEFAULT false NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "subunidades_tipo_codigo_uq" UNIQUE("tipo","codigo")
);
--> statement-breakpoint
CREATE TABLE "tanques_modelo" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"marca" text NOT NULL,
	"modelo" text NOT NULL,
	"capacidade_l" numeric(10, 2) NOT NULL,
	"simulado" boolean DEFAULT false NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tanques_modelo_marca_modelo_uq" UNIQUE("marca","modelo")
);
--> statement-breakpoint
CREATE TABLE "usuarios" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"logto_id" text NOT NULL,
	"email" text,
	"nome" text,
	"telefone" text,
	"papel" "papel",
	"papeis_logto" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"condutor_id" uuid,
	"filial_id" uuid,
	"ativo" boolean DEFAULT true NOT NULL,
	"ultimo_acesso_em" timestamp with time zone,
	"sincronizado_em" timestamp with time zone,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "usuarios_logtoId_unique" UNIQUE("logto_id")
);
--> statement-breakpoint
CREATE TABLE "utilizacoes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"veiculo_id" uuid NOT NULL,
	"condutor_id" uuid NOT NULL,
	"tipo" "utilizacao_tipo" NOT NULL,
	"saida_id" uuid,
	"km" integer NOT NULL,
	"combustivel" "nivel_combustivel" NOT NULL,
	"itinerario" text,
	"finalidade" text,
	"passageiros" integer,
	"declaracao_devolucao" boolean DEFAULT false NOT NULL,
	"latitude" double precision,
	"longitude" double precision,
	"registrado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"origem" "origem" DEFAULT 'web' NOT NULL,
	"id_mensagem" text,
	"atendimento_id" uuid,
	"simulado" boolean DEFAULT false NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "utilizacoes_idMensagem_unique" UNIQUE("id_mensagem")
);
--> statement-breakpoint
ALTER TABLE "chamados" ALTER COLUMN "sla_horas" SET DEFAULT 24;--> statement-breakpoint
ALTER TABLE "checklists" ALTER COLUMN "km" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "checklists" ALTER COLUMN "itens" SET DEFAULT '[]'::jsonb;--> statement-breakpoint
ALTER TABLE "checklists" ALTER COLUMN "fotos" SET DEFAULT '[]'::jsonb;--> statement-breakpoint
ALTER TABLE "documentos" ALTER COLUMN "url" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "documentos" ALTER COLUMN "sha256" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "veiculos" ALTER COLUMN "departamento_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "chamados" ADD COLUMN "resolvido_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "chamados" ADD COLUMN "id_mensagem" text;--> statement-breakpoint
ALTER TABLE "chamados" ADD COLUMN "atendimento_id" uuid;--> statement-breakpoint
ALTER TABLE "chamados" ADD COLUMN "foto_chave" text;--> statement-breakpoint
ALTER TABLE "chamados" ADD COLUMN "foto_sha256" char(64);--> statement-breakpoint
ALTER TABLE "chamados" ADD COLUMN "simulado" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "checklists" ADD COLUMN "modelo_id" uuid;--> statement-breakpoint
ALTER TABLE "checklists" ADD COLUMN "modelo_versao" integer;--> statement-breakpoint
ALTER TABLE "checklists" ADD COLUMN "itens_nok" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "checklists" ADD COLUMN "respostas" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "checklists" ADD COLUMN "observacoes" text;--> statement-breakpoint
ALTER TABLE "checklists" ADD COLUMN "origem" "origem" DEFAULT 'web' NOT NULL;--> statement-breakpoint
ALTER TABLE "checklists" ADD COLUMN "id_mensagem" text;--> statement-breakpoint
ALTER TABLE "checklists" ADD COLUMN "atendimento_id" uuid;--> statement-breakpoint
ALTER TABLE "checklists" ADD COLUMN "revisao" "revisao_situacao" DEFAULT 'pendente' NOT NULL;--> statement-breakpoint
ALTER TABLE "checklists" ADD COLUMN "revisado_por" text;--> statement-breakpoint
ALTER TABLE "checklists" ADD COLUMN "revisado_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "checklists" ADD COLUMN "revisao_observacao" text;--> statement-breakpoint
ALTER TABLE "checklists" ADD COLUMN "simulado" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "condutores" ADD COLUMN "telefone" text;--> statement-breakpoint
ALTER TABLE "condutores" ADD COLUMN "email" text;--> statement-breakpoint
ALTER TABLE "condutores" ADD COLUMN "papel" "papel" DEFAULT 'condutor' NOT NULL;--> statement-breakpoint
ALTER TABLE "condutores" ADD COLUMN "exigir_documentacao" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "condutores" ADD COLUMN "cadastro_bloqueado" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "condutores" ADD COLUMN "motivo_bloqueio" text;--> statement-breakpoint
ALTER TABLE "documentos" ADD COLUMN "condutor_id" uuid;--> statement-breakpoint
ALTER TABLE "documentos" ADD COLUMN "prazo_envio_dias" integer DEFAULT 30 NOT NULL;--> statement-breakpoint
ALTER TABLE "documentos" ADD COLUMN "mimetype" text;--> statement-breakpoint
ALTER TABLE "documentos" ADD COLUMN "enviado_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "documentos" ADD COLUMN "revisao" "revisao_situacao" DEFAULT 'pendente' NOT NULL;--> statement-breakpoint
ALTER TABLE "documentos" ADD COLUMN "revisado_por" text;--> statement-breakpoint
ALTER TABLE "documentos" ADD COLUMN "revisado_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "documentos" ADD COLUMN "revisao_observacao" text;--> statement-breakpoint
ALTER TABLE "documentos" ADD COLUMN "simulado" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "filiais" ADD COLUMN "empresa_id" uuid;--> statement-breakpoint
ALTER TABLE "manutencoes" ADD COLUMN "ordem_servico_id" uuid;--> statement-breakpoint
ALTER TABLE "manutencoes" ADD COLUMN "quem_pagou" text;--> statement-breakpoint
ALTER TABLE "manutencoes" ADD COLUMN "simulado" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "multas" ADD COLUMN "ait" text;--> statement-breakpoint
ALTER TABLE "multas" ADD COLUMN "local" text;--> statement-breakpoint
ALTER TABLE "multas" ADD COLUMN "prazo_indicacao" date;--> statement-breakpoint
ALTER TABLE "multas" ADD COLUMN "importacao_id" uuid;--> statement-breakpoint
ALTER TABLE "multas" ADD COLUMN "simulado" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "veiculos" ADD COLUMN "empresa_id" uuid;--> statement-breakpoint
ALTER TABLE "veiculos" ADD COLUMN "centro_custo_id" uuid;--> statement-breakpoint
ALTER TABLE "veiculos" ADD COLUMN "uso" "veiculo_uso" DEFAULT 'individual' NOT NULL;--> statement-breakpoint
ALTER TABLE "veiculos" ADD COLUMN "tipo" "veiculo_tipo";--> statement-breakpoint
ALTER TABLE "veiculos" ADD COLUMN "combustivel" "combustivel";--> statement-breakpoint
ALTER TABLE "veiculos" ADD COLUMN "capacidade_tanque_l" numeric(10, 2);--> statement-breakpoint
ALTER TABLE "veiculos" ADD COLUMN "renavam" text;--> statement-breakpoint
ALTER TABLE "veiculos" ADD COLUMN "chassi" text;--> statement-breakpoint
ALTER TABLE "veiculos" ADD COLUMN "cartao_final" char(4);--> statement-breakpoint
ALTER TABLE "veiculos" ADD COLUMN "cartao_status" "cartao_status" DEFAULT 'liberado' NOT NULL;--> statement-breakpoint
ALTER TABLE "veiculos" ADD COLUMN "cartao_motivo" text;--> statement-breakpoint
ALTER TABLE "veiculos" ADD COLUMN "cartao_atualizado_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "veiculos" ADD COLUMN "exigir_documentacao" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "abastecimentos" ADD CONSTRAINT "abastecimentos_veiculo_id_veiculos_id_fk" FOREIGN KEY ("veiculo_id") REFERENCES "public"."veiculos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "abastecimentos" ADD CONSTRAINT "abastecimentos_condutor_id_condutores_id_fk" FOREIGN KEY ("condutor_id") REFERENCES "public"."condutores"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "abastecimentos" ADD CONSTRAINT "abastecimentos_importacao_id_importacoes_id_fk" FOREIGN KEY ("importacao_id") REFERENCES "public"."importacoes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "atendimentos" ADD CONSTRAINT "atendimentos_pessoa_id_condutores_id_fk" FOREIGN KEY ("pessoa_id") REFERENCES "public"."condutores"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "atendimentos" ADD CONSTRAINT "atendimentos_veiculo_id_veiculos_id_fk" FOREIGN KEY ("veiculo_id") REFERENCES "public"."veiculos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "checklist_blocos" ADD CONSTRAINT "checklist_blocos_modelo_id_checklist_modelos_id_fk" FOREIGN KEY ("modelo_id") REFERENCES "public"."checklist_modelos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "checklist_fotos" ADD CONSTRAINT "checklist_fotos_checklist_id_checklists_id_fk" FOREIGN KEY ("checklist_id") REFERENCES "public"."checklists"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "checklist_fotos" ADD CONSTRAINT "checklist_fotos_foto_exigida_id_checklist_fotos_exigidas_id_fk" FOREIGN KEY ("foto_exigida_id") REFERENCES "public"."checklist_fotos_exigidas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "checklist_fotos_exigidas" ADD CONSTRAINT "checklist_fotos_exigidas_modelo_id_checklist_modelos_id_fk" FOREIGN KEY ("modelo_id") REFERENCES "public"."checklist_modelos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "checklist_itens" ADD CONSTRAINT "checklist_itens_bloco_id_checklist_blocos_id_fk" FOREIGN KEY ("bloco_id") REFERENCES "public"."checklist_blocos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comprovantes_abastecimento" ADD CONSTRAINT "comprovantes_abastecimento_veiculo_id_veiculos_id_fk" FOREIGN KEY ("veiculo_id") REFERENCES "public"."veiculos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comprovantes_abastecimento" ADD CONSTRAINT "comprovantes_abastecimento_condutor_id_condutores_id_fk" FOREIGN KEY ("condutor_id") REFERENCES "public"."condutores"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comprovantes_abastecimento" ADD CONSTRAINT "comprovantes_abastecimento_abastecimento_id_abastecimentos_id_fk" FOREIGN KEY ("abastecimento_id") REFERENCES "public"."abastecimentos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comprovantes_abastecimento" ADD CONSTRAINT "comprovantes_abastecimento_atendimento_id_atendimentos_id_fk" FOREIGN KEY ("atendimento_id") REFERENCES "public"."atendimentos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "danos" ADD CONSTRAINT "danos_veiculo_id_veiculos_id_fk" FOREIGN KEY ("veiculo_id") REFERENCES "public"."veiculos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "danos" ADD CONSTRAINT "danos_checklist_id_checklists_id_fk" FOREIGN KEY ("checklist_id") REFERENCES "public"."checklists"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "danos" ADD CONSTRAINT "danos_checklist_foto_id_checklist_fotos_id_fk" FOREIGN KEY ("checklist_foto_id") REFERENCES "public"."checklist_fotos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "danos" ADD CONSTRAINT "danos_posse_id_posses_veiculo_id_fk" FOREIGN KEY ("posse_id") REFERENCES "public"."posses_veiculo"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "danos" ADD CONSTRAINT "danos_condutor_id_condutores_id_fk" FOREIGN KEY ("condutor_id") REFERENCES "public"."condutores"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "eventos_cartao" ADD CONSTRAINT "eventos_cartao_veiculo_id_veiculos_id_fk" FOREIGN KEY ("veiculo_id") REFERENCES "public"."veiculos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fechamentos_mensais" ADD CONSTRAINT "fechamentos_mensais_filial_id_filiais_id_fk" FOREIGN KEY ("filial_id") REFERENCES "public"."filiais"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "liberacoes_abastecimento" ADD CONSTRAINT "liberacoes_abastecimento_veiculo_id_veiculos_id_fk" FOREIGN KEY ("veiculo_id") REFERENCES "public"."veiculos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "liberacoes_abastecimento" ADD CONSTRAINT "liberacoes_abastecimento_condutor_id_condutores_id_fk" FOREIGN KEY ("condutor_id") REFERENCES "public"."condutores"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "liberacoes_abastecimento" ADD CONSTRAINT "liberacoes_abastecimento_atendimento_id_atendimentos_id_fk" FOREIGN KEY ("atendimento_id") REFERENCES "public"."atendimentos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orcamentos" ADD CONSTRAINT "orcamentos_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orcamentos" ADD CONSTRAINT "orcamentos_filial_id_filiais_id_fk" FOREIGN KEY ("filial_id") REFERENCES "public"."filiais"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orcamentos" ADD CONSTRAINT "orcamentos_centro_custo_id_subunidades_id_fk" FOREIGN KEY ("centro_custo_id") REFERENCES "public"."subunidades"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orcamentos" ADD CONSTRAINT "orcamentos_importacao_id_importacoes_id_fk" FOREIGN KEY ("importacao_id") REFERENCES "public"."importacoes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ordens_servico" ADD CONSTRAINT "ordens_servico_veiculo_id_veiculos_id_fk" FOREIGN KEY ("veiculo_id") REFERENCES "public"."veiculos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ordens_servico" ADD CONSTRAINT "ordens_servico_filial_id_filiais_id_fk" FOREIGN KEY ("filial_id") REFERENCES "public"."filiais"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ordens_servico" ADD CONSTRAINT "ordens_servico_chamado_id_chamados_id_fk" FOREIGN KEY ("chamado_id") REFERENCES "public"."chamados"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ordens_servico" ADD CONSTRAINT "ordens_servico_atendimento_id_atendimentos_id_fk" FOREIGN KEY ("atendimento_id") REFERENCES "public"."atendimentos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "posses_veiculo" ADD CONSTRAINT "posses_veiculo_veiculo_id_veiculos_id_fk" FOREIGN KEY ("veiculo_id") REFERENCES "public"."veiculos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "posses_veiculo" ADD CONSTRAINT "posses_veiculo_condutor_id_condutores_id_fk" FOREIGN KEY ("condutor_id") REFERENCES "public"."condutores"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rastreamentos_km" ADD CONSTRAINT "rastreamentos_km_veiculo_id_veiculos_id_fk" FOREIGN KEY ("veiculo_id") REFERENCES "public"."veiculos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rastreamentos_km" ADD CONSTRAINT "rastreamentos_km_importacao_id_importacoes_id_fk" FOREIGN KEY ("importacao_id") REFERENCES "public"."importacoes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "registros_km" ADD CONSTRAINT "registros_km_veiculo_id_veiculos_id_fk" FOREIGN KEY ("veiculo_id") REFERENCES "public"."veiculos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "registros_km" ADD CONSTRAINT "registros_km_condutor_id_condutores_id_fk" FOREIGN KEY ("condutor_id") REFERENCES "public"."condutores"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "registros_km" ADD CONSTRAINT "registros_km_atendimento_id_atendimentos_id_fk" FOREIGN KEY ("atendimento_id") REFERENCES "public"."atendimentos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "regras_abastecimento" ADD CONSTRAINT "regras_abastecimento_filial_id_filiais_id_fk" FOREIGN KEY ("filial_id") REFERENCES "public"."filiais"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "regras_abastecimento" ADD CONSTRAINT "regras_abastecimento_veiculo_id_veiculos_id_fk" FOREIGN KEY ("veiculo_id") REFERENCES "public"."veiculos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "revisoes_programadas" ADD CONSTRAINT "revisoes_programadas_veiculo_id_veiculos_id_fk" FOREIGN KEY ("veiculo_id") REFERENCES "public"."veiculos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "revisoes_programadas" ADD CONSTRAINT "revisoes_programadas_manutencao_id_manutencoes_id_fk" FOREIGN KEY ("manutencao_id") REFERENCES "public"."manutencoes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subunidades" ADD CONSTRAINT "subunidades_pai_id_subunidades_id_fk" FOREIGN KEY ("pai_id") REFERENCES "public"."subunidades"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subunidades" ADD CONSTRAINT "subunidades_filial_id_filiais_id_fk" FOREIGN KEY ("filial_id") REFERENCES "public"."filiais"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usuarios" ADD CONSTRAINT "usuarios_condutor_id_condutores_id_fk" FOREIGN KEY ("condutor_id") REFERENCES "public"."condutores"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usuarios" ADD CONSTRAINT "usuarios_filial_id_filiais_id_fk" FOREIGN KEY ("filial_id") REFERENCES "public"."filiais"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "utilizacoes" ADD CONSTRAINT "utilizacoes_veiculo_id_veiculos_id_fk" FOREIGN KEY ("veiculo_id") REFERENCES "public"."veiculos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "utilizacoes" ADD CONSTRAINT "utilizacoes_condutor_id_condutores_id_fk" FOREIGN KEY ("condutor_id") REFERENCES "public"."condutores"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "utilizacoes" ADD CONSTRAINT "utilizacoes_saida_id_utilizacoes_id_fk" FOREIGN KEY ("saida_id") REFERENCES "public"."utilizacoes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "utilizacoes" ADD CONSTRAINT "utilizacoes_atendimento_id_atendimentos_id_fk" FOREIGN KEY ("atendimento_id") REFERENCES "public"."atendimentos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "abastecimentos_veiculo_ocorrido_idx" ON "abastecimentos" USING btree ("veiculo_id","ocorrido_em");--> statement-breakpoint
CREATE INDEX "atendimentos_pessoa_idx" ON "atendimentos" USING btree ("pessoa_id","aberto_em");--> statement-breakpoint
CREATE INDEX "checklist_blocos_modelo_idx" ON "checklist_blocos" USING btree ("modelo_id");--> statement-breakpoint
CREATE INDEX "checklist_fotos_checklist_idx" ON "checklist_fotos" USING btree ("checklist_id");--> statement-breakpoint
CREATE INDEX "checklist_fotos_exigidas_modelo_idx" ON "checklist_fotos_exigidas" USING btree ("modelo_id");--> statement-breakpoint
CREATE INDEX "checklist_itens_bloco_idx" ON "checklist_itens" USING btree ("bloco_id");--> statement-breakpoint
CREATE INDEX "comprovantes_veiculo_idx" ON "comprovantes_abastecimento" USING btree ("veiculo_id");--> statement-breakpoint
CREATE INDEX "danos_veiculo_idx" ON "danos" USING btree ("veiculo_id");--> statement-breakpoint
CREATE INDEX "eventos_cartao_veiculo_idx" ON "eventos_cartao" USING btree ("veiculo_id","executado_em");--> statement-breakpoint
CREATE INDEX "importacoes_fonte_idx" ON "importacoes" USING btree ("fonte","criado_em");--> statement-breakpoint
CREATE INDEX "liberacoes_veiculo_idx" ON "liberacoes_abastecimento" USING btree ("veiculo_id");--> statement-breakpoint
CREATE INDEX "ordens_servico_veiculo_idx" ON "ordens_servico" USING btree ("veiculo_id");--> statement-breakpoint
CREATE INDEX "posses_veiculo_veiculo_inicio_idx" ON "posses_veiculo" USING btree ("veiculo_id","inicio");--> statement-breakpoint
CREATE INDEX "registros_km_veiculo_idx" ON "registros_km" USING btree ("veiculo_id","registrado_em");--> statement-breakpoint
CREATE INDEX "regras_abastecimento_escopo_idx" ON "regras_abastecimento" USING btree ("escopo","filial_id","veiculo_id");--> statement-breakpoint
CREATE INDEX "revisoes_programadas_veiculo_idx" ON "revisoes_programadas" USING btree ("veiculo_id");--> statement-breakpoint
CREATE INDEX "utilizacoes_veiculo_idx" ON "utilizacoes" USING btree ("veiculo_id","registrado_em");--> statement-breakpoint
ALTER TABLE "chamados" ADD CONSTRAINT "chamados_atendimento_id_atendimentos_id_fk" FOREIGN KEY ("atendimento_id") REFERENCES "public"."atendimentos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "checklists" ADD CONSTRAINT "checklists_modelo_id_checklist_modelos_id_fk" FOREIGN KEY ("modelo_id") REFERENCES "public"."checklist_modelos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "checklists" ADD CONSTRAINT "checklists_atendimento_id_atendimentos_id_fk" FOREIGN KEY ("atendimento_id") REFERENCES "public"."atendimentos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documentos" ADD CONSTRAINT "documentos_condutor_id_condutores_id_fk" FOREIGN KEY ("condutor_id") REFERENCES "public"."condutores"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "filiais" ADD CONSTRAINT "filiais_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "manutencoes" ADD CONSTRAINT "manutencoes_ordem_servico_id_ordens_servico_id_fk" FOREIGN KEY ("ordem_servico_id") REFERENCES "public"."ordens_servico"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "multas" ADD CONSTRAINT "multas_importacao_id_importacoes_id_fk" FOREIGN KEY ("importacao_id") REFERENCES "public"."importacoes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "veiculos" ADD CONSTRAINT "veiculos_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "veiculos" ADD CONSTRAINT "veiculos_centro_custo_id_subunidades_id_fk" FOREIGN KEY ("centro_custo_id") REFERENCES "public"."subunidades"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "chamados_veiculo_idx" ON "chamados" USING btree ("veiculo_id");--> statement-breakpoint
CREATE INDEX "chamados_status_idx" ON "chamados" USING btree ("status");--> statement-breakpoint
CREATE INDEX "condutores_filial_idx" ON "condutores" USING btree ("filial_id");--> statement-breakpoint
CREATE INDEX "veiculos_condutor_idx" ON "veiculos" USING btree ("condutor_id");--> statement-breakpoint
ALTER TABLE "chamados" ADD CONSTRAINT "chamados_idMensagem_unique" UNIQUE("id_mensagem");--> statement-breakpoint
ALTER TABLE "checklists" ADD CONSTRAINT "checklists_idMensagem_unique" UNIQUE("id_mensagem");--> statement-breakpoint
ALTER TABLE "condutores" ADD CONSTRAINT "condutores_telefone_unique" UNIQUE("telefone");