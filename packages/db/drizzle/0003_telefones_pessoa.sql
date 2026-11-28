CREATE TABLE "telefones_pessoa" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"condutor_id" uuid NOT NULL,
	"telefone" text NOT NULL,
	"principal" boolean DEFAULT false NOT NULL,
	"verificado" boolean DEFAULT false NOT NULL,
	"simulado" boolean DEFAULT false NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "telefones_pessoa_telefone_unique" UNIQUE("telefone"),
	CONSTRAINT "telefones_pessoa_e164_ck" CHECK ("telefones_pessoa"."telefone" ~ '^\+[1-9][0-9]{7,14}$')
);
--> statement-breakpoint
ALTER TABLE "telefones_pessoa" ADD CONSTRAINT "telefones_pessoa_condutor_id_condutores_id_fk" FOREIGN KEY ("condutor_id") REFERENCES "public"."condutores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "telefones_pessoa_condutor_idx" ON "telefones_pessoa" USING btree ("condutor_id");--> statement-breakpoint
CREATE UNIQUE INDEX "telefones_pessoa_principal_uq" ON "telefones_pessoa" USING btree ("condutor_id") WHERE "telefones_pessoa"."principal";
--> statement-breakpoint
-- Normaliza para E.164 (+ e 8 a 15 dígitos), igual a normalizarTelefoneE164 de @frota/domain:
-- remove o que não é dígito e o prefixo 00; número brasileiro sem DDI (10 ou 11 dígitos) ganha 55.
CREATE OR REPLACE FUNCTION telefone_e164(bruto text) RETURNS text
LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN d ~ '^[1-9][0-9]{7,14}$' THEN '+' || d END
  FROM (
    SELECT CASE
      WHEN digitos LIKE '00%' THEN substr(digitos, 3)
      WHEN length(digitos) IN (10, 11) AND digitos NOT LIKE '55%' AND digitos NOT LIKE '0%'
        THEN '55' || digitos
      ELSE digitos
    END AS d
    FROM (SELECT regexp_replace(coalesce(bruto, ''), '\D', '', 'g') AS digitos) AS x
  ) AS y
$$;
--> statement-breakpoint
-- Migração de dados: o telefone atual de cada cadastro vira o principal (não verificado).
INSERT INTO "telefones_pessoa" ("condutor_id", "telefone", "principal", "verificado", "simulado")
SELECT "id", telefone_e164("telefone"), true, false, "simulado"
FROM "condutores"
WHERE telefone_e164("telefone") IS NOT NULL
ON CONFLICT ("telefone") DO NOTHING;
--> statement-breakpoint
-- Compatibilidade: condutores.telefone continua existindo como espelho do principal. Quem
-- grava a coluna (cadastro, seed, importação) mantém telefones_pessoa em dia por este trigger.
-- Número que já é de outra pessoa em telefones_pessoa é recusado (23505, vira 409 na API).
CREATE OR REPLACE FUNCTION condutores_sincroniza_telefone() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  novo text := telefone_e164(NEW.telefone);
BEGIN
  IF novo IS NULL THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.telefone IS NOT DISTINCT FROM NEW.telefone THEN
    RETURN NEW;
  END IF;
  IF EXISTS (
    SELECT 1 FROM telefones_pessoa WHERE telefone = novo AND condutor_id <> NEW.id
  ) THEN
    RAISE EXCEPTION 'Telefone % já pertence a outra pessoa', novo
      USING ERRCODE = 'unique_violation', CONSTRAINT = 'telefones_pessoa_telefone_unique';
  END IF;
  UPDATE telefones_pessoa SET principal = false
  WHERE condutor_id = NEW.id AND principal AND telefone <> novo;
  INSERT INTO telefones_pessoa (condutor_id, telefone, principal, simulado)
  VALUES (NEW.id, novo, true, NEW.simulado)
  ON CONFLICT (telefone) DO UPDATE SET principal = true;
  RETURN NEW;
END
$$;
--> statement-breakpoint
CREATE TRIGGER condutores_telefone_sincroniza
AFTER INSERT OR UPDATE OF telefone ON "condutores"
FOR EACH ROW EXECUTE FUNCTION condutores_sincroniza_telefone();