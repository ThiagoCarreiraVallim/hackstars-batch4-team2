-- #127: o acesso passa a 4 níveis (condutor, gestor_filial, gestao_frota, diretoria).
-- Quem tinha um papel extinto vai para o nível novo: admin_ti → gestao_frota,
-- financeiro → diretoria, prestador → sem papel. Os valores continuam no enum `papel`, sem uso.
-- Cada linha alterada grava um evento no audit_log (append-only) com o antes e o depois, sem
-- dado pessoal. Idempotente: rodar de novo não acha mais nada para mudar.

-- 1. usuarios: papeis_logto sem os legados (com o nível novo no lugar) e papel recalculado
WITH alvo AS (
	SELECT
		u.id,
		u.logto_id,
		u.papel AS papel_antes,
		u.papeis_logto AS papeis_antes,
		COALESCE(
			(
				SELECT jsonb_agg(m.papel ORDER BY m.ordem)
				FROM (
					SELECT DISTINCT ON (x.papel) x.papel, x.ordem
					FROM (
						SELECT
							CASE e.valor
								WHEN 'admin_ti' THEN 'gestao_frota'
								WHEN 'financeiro' THEN 'diretoria'
								WHEN 'prestador' THEN NULL
								ELSE e.valor
							END AS papel,
							e.ordem
						FROM jsonb_array_elements_text(u.papeis_logto) WITH ORDINALITY AS e(valor, ordem)
					) x
					WHERE x.papel IS NOT NULL
					ORDER BY x.papel, x.ordem
				) m
			),
			'[]'::jsonb
		) AS papeis_depois
	FROM "usuarios" u
	WHERE u.papel IN ('admin_ti', 'financeiro', 'prestador')
		OR u.papeis_logto ?| ARRAY['admin_ti', 'financeiro', 'prestador']
),
calculado AS (
	SELECT
		a.*,
		CASE
			WHEN a.papel_antes = 'admin_ti' THEN 'gestao_frota'::"papel"
			WHEN a.papel_antes = 'financeiro' THEN 'diretoria'::"papel"
			WHEN a.papel_antes = 'prestador' OR a.papel_antes IS NULL THEN
				-- o de maior alcance entre os que sobraram (PRIORIDADE_PAPEIS da API)
				CASE
					WHEN a.papeis_depois ? 'gestao_frota' THEN 'gestao_frota'::"papel"
					WHEN a.papeis_depois ? 'diretoria' THEN 'diretoria'::"papel"
					WHEN a.papeis_depois ? 'gestor_filial' THEN 'gestor_filial'::"papel"
					WHEN a.papeis_depois ? 'condutor' THEN 'condutor'::"papel"
				END
			ELSE a.papel_antes
		END AS papel_depois
	FROM alvo a
),
alterados AS (
	UPDATE "usuarios" u
	SET papel = c.papel_depois, papeis_logto = c.papeis_depois, atualizado_em = now()
	FROM calculado c
	WHERE u.id = c.id
	RETURNING c.*
)
INSERT INTO "audit_log" ("ator_id", "acao", "entidade", "entidade_id", "origem", "dados")
SELECT
	'sistema',
	'usuario.papel_migrado',
	'usuario',
	a.id::text,
	'sistema',
	jsonb_build_object(
		'migracao', '0027_quatro_niveis',
		'logtoId', a.logto_id,
		'papelAntes', a.papel_antes,
		'papelDepois', a.papel_depois,
		'papeisLogtoAntes', a.papeis_antes,
		'papeisLogtoDepois', a.papeis_depois,
		'semAcesso', a.papel_depois IS NULL
	)
FROM alterados a;--> statement-breakpoint

-- 2. condutores (nível do cadastro, NOT NULL): admin_ti → gestao_frota, financeiro → diretoria,
-- prestador → condutor (o nível mínimo; o acesso de verdade é o papel no Logto, que o script
-- infra/logto/migrar-papeis.ts tira).
WITH alterados AS (
	UPDATE "condutores" c
	SET papel = CASE c.papel
			WHEN 'admin_ti' THEN 'gestao_frota'::"papel"
			WHEN 'financeiro' THEN 'diretoria'::"papel"
			ELSE 'condutor'::"papel"
		END,
		atualizado_em = now()
	FROM "condutores" antes
	WHERE antes.id = c.id AND c.papel IN ('admin_ti', 'financeiro', 'prestador')
	RETURNING c.id, antes.papel AS papel_antes, c.papel AS papel_depois
)
INSERT INTO "audit_log" ("ator_id", "acao", "entidade", "entidade_id", "origem", "dados")
SELECT
	'sistema',
	'condutor.papel_migrado',
	'condutor',
	a.id::text,
	'sistema',
	jsonb_build_object(
		'migracao', '0027_quatro_niveis',
		'papelAntes', a.papel_antes,
		'papelDepois', a.papel_depois
	)
FROM alterados a;
