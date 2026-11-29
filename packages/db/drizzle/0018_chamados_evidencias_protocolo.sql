CREATE TYPE "public"."evidencia_tipo" AS ENUM('foto', 'video', 'documento');--> statement-breakpoint
CREATE TABLE "categorias_chamado" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nome" text NOT NULL,
	"prazo_dias" integer NOT NULL,
	"prioridade" "prioridade" NOT NULL,
	"evidencia_obrigatoria" boolean DEFAULT false NOT NULL,
	"ordem" integer DEFAULT 0 NOT NULL,
	"ativo" boolean DEFAULT true NOT NULL,
	CONSTRAINT "categorias_chamado_nome_unique" UNIQUE("nome")
);
--> statement-breakpoint
CREATE TABLE "chamado_evidencias" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"chamado_id" uuid NOT NULL,
	"tipo" "evidencia_tipo" NOT NULL,
	"nome" text NOT NULL,
	"chave" text NOT NULL,
	"sha256" char(64) NOT NULL,
	"mimetype" text NOT NULL,
	"tamanho_bytes" integer NOT NULL,
	"enviado_por" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "chamado_historico" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"chamado_id" uuid NOT NULL,
	"em" timestamp with time zone DEFAULT now() NOT NULL,
	"ator_id" text,
	"ator_nome" text,
	"de_status" "chamado_status",
	"para_status" "chamado_status",
	"responsavel" text,
	"texto" text NOT NULL
);
--> statement-breakpoint
-- protocolo entra nulo, recebe o backfill e só no fim vira NOT NULL + UNIQUE
ALTER TABLE "chamados" ADD COLUMN "protocolo" text;--> statement-breakpoint
ALTER TABLE "chamados" ADD COLUMN "categoria_id" uuid;--> statement-breakpoint
ALTER TABLE "chamados" ADD COLUMN "prazo_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "chamados" ADD COLUMN "em_tratamento_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "chamado_evidencias" ADD CONSTRAINT "chamado_evidencias_chamado_id_chamados_id_fk" FOREIGN KEY ("chamado_id") REFERENCES "public"."chamados"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chamado_historico" ADD CONSTRAINT "chamado_historico_chamado_id_chamados_id_fk" FOREIGN KEY ("chamado_id") REFERENCES "public"."chamados"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "chamado_evidencias_chamado_idx" ON "chamado_evidencias" USING btree ("chamado_id");--> statement-breakpoint
CREATE INDEX "chamado_historico_chamado_idx" ON "chamado_historico" USING btree ("chamado_id","em");--> statement-breakpoint
ALTER TABLE "chamados" ADD CONSTRAINT "chamados_categoria_id_categorias_chamado_id_fk" FOREIGN KEY ("categoria_id") REFERENCES "public"."categorias_chamado"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
-- Categorias do C5 (configuração, não é dado simulado). Espelha CATEGORIAS_CHAMADO_C5 do domain.
INSERT INTO "categorias_chamado" ("nome", "prazo_dias", "prioridade", "evidencia_obrigatoria", "ordem") VALUES
	('Freio', 1, 'alta', false, 1),
	('Luz de alerta', 1, 'alta', false, 2),
	('Pneu', 3, 'media', true, 3),
	('Óleo', 5, 'baixa', false, 4),
	('Motor', 2, 'alta', false, 5),
	('Elétrica', 3, 'media', false, 6),
	('Lataria', 7, 'baixa', true, 7),
	('Outro', 3, 'media', false, 8),
	('Vidro', 4, 'baixa', true, 9),
	('Ar-condicionado', 5, 'baixa', false, 10),
	('Bateria', 2, 'media', false, 11)
ON CONFLICT ("nome") DO NOTHING;--> statement-breakpoint
-- categoria_id pelo nome normalizado (sem acento, sem caixa) e os sinônimos do agente
-- (categoriaPorNome no domain); sem par = Outro.
WITH "norm" AS (
	SELECT "id", regexp_replace(translate(lower(trim("categoria")), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'), '\s+', ' ', 'g') AS "t"
	FROM "chamados"
), "alvo" AS (
	SELECT "id", CASE "t"
		WHEN 'pneus' THEN 'pneu' WHEN 'borracharia' THEN 'pneu'
		WHEN 'funilaria' THEN 'lataria' WHEN 'dano' THEN 'lataria'
		WHEN 'vidros' THEN 'vidro' WHEN 'para-brisa' THEN 'vidro'
		WHEN 'mecanica' THEN 'motor' WHEN 'freios' THEN 'freio' WHEN 'luz' THEN 'luz de alerta'
		WHEN 'ar' THEN 'ar-condicionado' WHEN 'ar condicionado' THEN 'ar-condicionado'
		WHEN 'baterias' THEN 'bateria'
		ELSE "t" END AS "t"
	FROM "norm"
)
UPDATE "chamados" AS "c"
SET "categoria_id" = coalesce("k"."id", (SELECT "id" FROM "categorias_chamado" WHERE "nome" = 'Outro'))
FROM "alvo" AS "a"
LEFT JOIN "categorias_chamado" AS "k"
	ON translate(lower("k"."nome"), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc') = "a"."t"
WHERE "a"."id" = "c"."id";--> statement-breakpoint
-- prazo_em = aberto_em + prazo da categoria
UPDATE "chamados" AS "c"
SET "prazo_em" = "c"."aberto_em" + "k"."prazo_dias" * interval '1 day'
FROM "categorias_chamado" AS "k"
WHERE "k"."id" = "c"."categoria_id";--> statement-breakpoint
-- protocolo OS-AAAAMMDD-NNNN no dia de Cuiabá, continuando depois do maior código já usado
-- no dia por atendimentos e OS manuais (o mesmo código nunca indica duas coisas).
WITH "base" AS (
	SELECT "id",
		to_char("aberto_em" AT TIME ZONE 'America/Cuiaba', 'YYYYMMDD') AS "dia",
		row_number() OVER (
			PARTITION BY to_char("aberto_em" AT TIME ZONE 'America/Cuiaba', 'YYYYMMDD')
			ORDER BY "aberto_em", "id"
		) AS "n"
	FROM "chamados"
), "usados" AS (
	SELECT substr("codigo", 4, 8) AS "dia", max(right("codigo", 4)::integer) AS "ultimo"
	FROM (SELECT "codigo" FROM "atendimentos" UNION ALL SELECT "codigo" FROM "ordens_servico") AS "x"
	WHERE "codigo" ~ '^OS-[0-9]{8}-[0-9]{4}$'
	GROUP BY 1
)
UPDATE "chamados" AS "c"
SET "protocolo" = 'OS-' || "b"."dia" || '-' || lpad(("b"."n" + coalesce("u"."ultimo", 0))::text, 4, '0')
FROM "base" AS "b"
LEFT JOIN "usados" AS "u" ON "u"."dia" = "b"."dia"
WHERE "b"."id" = "c"."id";--> statement-breakpoint
-- cada foto antiga vira uma evidência `foto` (foto_chave/foto_sha256 ficam por compatibilidade)
INSERT INTO "chamado_evidencias" ("chamado_id", "tipo", "nome", "chave", "sha256", "mimetype", "tamanho_bytes", "criado_em")
SELECT "id", 'foto', 'foto', "foto_chave",
	coalesce("foto_sha256", substring("foto_chave" from '([a-f0-9]{64})\.[a-z0-9]+$')),
	CASE lower(substring("foto_chave" from '\.([A-Za-z0-9]+)$'))
		WHEN 'png' THEN 'image/png' WHEN 'webp' THEN 'image/webp'
		WHEN 'heic' THEN 'image/heic' WHEN 'heif' THEN 'image/heif'
		WHEN 'pdf' THEN 'application/pdf' ELSE 'image/jpeg' END,
	0, "aberto_em"
FROM "chamados"
WHERE "foto_chave" IS NOT NULL
	AND coalesce("foto_sha256", substring("foto_chave" from '([a-f0-9]{64})\.[a-z0-9]+$')) IS NOT NULL;--> statement-breakpoint
-- um evento de abertura por chamado
INSERT INTO "chamado_historico" ("chamado_id", "em", "para_status", "texto")
SELECT "id", "aberto_em", 'aberto',
	'Aberto por ' || CASE "canal" WHEN 'whatsapp' THEN 'WhatsApp' WHEN 'formulario' THEN 'App' WHEN 'web' THEN 'Web' ELSE "canal" END
FROM "chamados";--> statement-breakpoint
ALTER TABLE "chamados" ALTER COLUMN "protocolo" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "chamados" ADD CONSTRAINT "chamados_protocolo_unique" UNIQUE("protocolo");