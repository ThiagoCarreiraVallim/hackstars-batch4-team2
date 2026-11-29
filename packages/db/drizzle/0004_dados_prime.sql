CREATE TYPE "public"."origem_dado" AS ENUM('sistema', 'simulado', 'prime_anonimizado');--> statement-breakpoint
CREATE TYPE "public"."produto_posto" AS ENUM('gasolina', 'etanol', 'diesel', 'diesel_s10');--> statement-breakpoint
CREATE TYPE "public"."vinculo_prime" AS ENUM('proprio', 'locado', 'emprestado');--> statement-breakpoint
CREATE TABLE "postos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"cnpj" char(14) NOT NULL,
	"nome" text NOT NULL,
	"razao_social" text,
	"endereco" text,
	"bairro" text,
	"cidade" text,
	"uf" char(2),
	"telefone" text,
	"latitude" double precision,
	"longitude" double precision,
	"horario_funcionamento" text,
	"situacao_rede" text,
	"origem_dado" "origem_dado" DEFAULT 'sistema' NOT NULL,
	"simulado" boolean DEFAULT false NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "postos_cnpj_unique" UNIQUE("cnpj")
);
--> statement-breakpoint
CREATE TABLE "precos_postos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"posto_id" uuid NOT NULL,
	"produto" "produto_posto" NOT NULL,
	"preco" numeric(10, 3) NOT NULL,
	"atualizado_em" timestamp with time zone NOT NULL,
	"coletado_em" date NOT NULL,
	"importacao_id" uuid,
	"origem_dado" "origem_dado" DEFAULT 'sistema' NOT NULL,
	"simulado" boolean DEFAULT false NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "precos_postos_posto_produto_atualizado_uq" UNIQUE("posto_id","produto","atualizado_em")
);
--> statement-breakpoint
ALTER TABLE "condutores" ALTER COLUMN "cpf" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "condutores" ALTER COLUMN "cnh_validade" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "veiculos" ALTER COLUMN "ano" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "abastecimentos" ADD COLUMN "posto_id" uuid;--> statement-breakpoint
ALTER TABLE "abastecimentos" ADD COLUMN "preco_litro" numeric(10, 3);--> statement-breakpoint
ALTER TABLE "abastecimentos" ADD COLUMN "km_anterior" integer;--> statement-breakpoint
ALTER TABLE "abastecimentos" ADD COLUMN "produto_prime" text;--> statement-breakpoint
ALTER TABLE "abastecimentos" ADD COLUMN "tipo_venda_prime" text;--> statement-breakpoint
ALTER TABLE "abastecimentos" ADD COLUMN "km_por_litro_prime" numeric(10, 2);--> statement-breakpoint
ALTER TABLE "abastecimentos" ADD COLUMN "emissao_co2_kg" numeric(10, 2);--> statement-breakpoint
ALTER TABLE "abastecimentos" ADD COLUMN "origem_dado" "origem_dado" DEFAULT 'sistema' NOT NULL;--> statement-breakpoint
ALTER TABLE "condutores" ADD COLUMN "cnh_categoria" text;--> statement-breakpoint
ALTER TABLE "condutores" ADD COLUMN "subunidade_id" uuid;--> statement-breakpoint
ALTER TABLE "condutores" ADD COLUMN "empresa_id" uuid;--> statement-breakpoint
ALTER TABLE "condutores" ADD COLUMN "codigo_prime" integer;--> statement-breakpoint
ALTER TABLE "condutores" ADD COLUMN "chave_anonima" text;--> statement-breakpoint
ALTER TABLE "condutores" ADD COLUMN "cargo" text;--> statement-breakpoint
ALTER TABLE "condutores" ADD COLUMN "origem_dado" "origem_dado" DEFAULT 'sistema' NOT NULL;--> statement-breakpoint
ALTER TABLE "empresas" ADD COLUMN "codigo_prime" integer;--> statement-breakpoint
ALTER TABLE "filiais" ADD COLUMN "unidade_prime" text;--> statement-breakpoint
ALTER TABLE "filiais" ADD COLUMN "origem_dado" "origem_dado" DEFAULT 'sistema' NOT NULL;--> statement-breakpoint
ALTER TABLE "subunidades" ADD COLUMN "origem_dado" "origem_dado" DEFAULT 'sistema' NOT NULL;--> statement-breakpoint
ALTER TABLE "veiculos" ADD COLUMN "codigo_prime" integer;--> statement-breakpoint
ALTER TABLE "veiculos" ADD COLUMN "chave_anonima" text;--> statement-breakpoint
ALTER TABLE "veiculos" ADD COLUMN "prefixo" text;--> statement-breakpoint
ALTER TABLE "veiculos" ADD COLUMN "vinculo_prime" "vinculo_prime";--> statement-breakpoint
ALTER TABLE "veiculos" ADD COLUMN "tipo_prime" text;--> statement-breakpoint
ALTER TABLE "veiculos" ADD COLUMN "saldo_contratado" numeric(12, 2);--> statement-breakpoint
ALTER TABLE "veiculos" ADD COLUMN "saldo_restante" numeric(12, 2);--> statement-breakpoint
ALTER TABLE "veiculos" ADD COLUMN "dados_prime" jsonb;--> statement-breakpoint
ALTER TABLE "veiculos" ADD COLUMN "prime_atualizado_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "veiculos" ADD COLUMN "origem_dado" "origem_dado" DEFAULT 'sistema' NOT NULL;--> statement-breakpoint
ALTER TABLE "precos_postos" ADD CONSTRAINT "precos_postos_posto_id_postos_id_fk" FOREIGN KEY ("posto_id") REFERENCES "public"."postos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "precos_postos" ADD CONSTRAINT "precos_postos_importacao_id_importacoes_id_fk" FOREIGN KEY ("importacao_id") REFERENCES "public"."importacoes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "precos_postos_produto_idx" ON "precos_postos" USING btree ("produto","atualizado_em");--> statement-breakpoint
ALTER TABLE "abastecimentos" ADD CONSTRAINT "abastecimentos_posto_id_postos_id_fk" FOREIGN KEY ("posto_id") REFERENCES "public"."postos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "condutores" ADD CONSTRAINT "condutores_subunidade_id_subunidades_id_fk" FOREIGN KEY ("subunidade_id") REFERENCES "public"."subunidades"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "condutores" ADD CONSTRAINT "condutores_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "abastecimentos_posto_idx" ON "abastecimentos" USING btree ("posto_id");--> statement-breakpoint
CREATE UNIQUE INDEX "condutores_empresa_codigo_prime_uq" ON "condutores" USING btree ("empresa_id","codigo_prime");--> statement-breakpoint
CREATE UNIQUE INDEX "filiais_empresa_unidade_prime_uq" ON "filiais" USING btree ("empresa_id","unidade_prime");--> statement-breakpoint
CREATE UNIQUE INDEX "veiculos_empresa_codigo_prime_uq" ON "veiculos" USING btree ("empresa_id","codigo_prime");--> statement-breakpoint
ALTER TABLE "condutores" ADD CONSTRAINT "condutores_chaveAnonima_unique" UNIQUE("chave_anonima");--> statement-breakpoint
ALTER TABLE "empresas" ADD CONSTRAINT "empresas_codigoPrime_unique" UNIQUE("codigo_prime");--> statement-breakpoint
ALTER TABLE "veiculos" ADD CONSTRAINT "veiculos_chaveAnonima_unique" UNIQUE("chave_anonima");