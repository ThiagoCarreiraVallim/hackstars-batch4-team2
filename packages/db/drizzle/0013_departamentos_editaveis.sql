CREATE TABLE "usuario_departamentos" (
	"usuario_id" uuid NOT NULL,
	"departamento_id" uuid NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"criado_por" text,
	CONSTRAINT "usuario_departamentos_usuario_id_departamento_id_pk" PRIMARY KEY("usuario_id","departamento_id")
);
--> statement-breakpoint
-- C4: código deixa de ser enum fixo; USING preserva os valores (mesmo id, código e nome).
ALTER TABLE "departamentos" ALTER COLUMN "codigo" SET DATA TYPE text USING "codigo"::text;--> statement-breakpoint
ALTER TABLE "condutores" ADD COLUMN "departamento_id" uuid;--> statement-breakpoint
ALTER TABLE "departamentos" ADD COLUMN "ativo" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "departamentos" ADD COLUMN "simulado" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "departamentos" ADD COLUMN "criado_em" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "departamentos" ADD COLUMN "atualizado_em" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "usuario_departamentos" ADD CONSTRAINT "usuario_departamentos_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usuario_departamentos" ADD CONSTRAINT "usuario_departamentos_departamento_id_departamentos_id_fk" FOREIGN KEY ("departamento_id") REFERENCES "public"."departamentos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "usuario_departamentos_departamento_idx" ON "usuario_departamentos" USING btree ("departamento_id");--> statement-breakpoint
ALTER TABLE "condutores" ADD CONSTRAINT "condutores_departamento_id_departamentos_id_fk" FOREIGN KEY ("departamento_id") REFERENCES "public"."departamentos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "condutores_departamento_idx" ON "condutores" USING btree ("departamento_id");--> statement-breakpoint
-- Backfill: a pessoa recebe o departamento do veículo fixo dela, quando ele é único.
UPDATE "condutores" c
   SET "departamento_id" = v."departamento_id"
  FROM (
    SELECT "condutor_id", min("departamento_id"::text)::uuid AS "departamento_id"
      FROM "veiculos"
     WHERE "condutor_id" IS NOT NULL AND "departamento_id" IS NOT NULL
     GROUP BY "condutor_id"
    HAVING count(DISTINCT "departamento_id") = 1
  ) v
 WHERE c."id" = v."condutor_id" AND c."departamento_id" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "departamentos_nome_uq" ON "departamentos" USING btree (lower("nome"));--> statement-breakpoint
DROP TYPE "public"."departamento_codigo";