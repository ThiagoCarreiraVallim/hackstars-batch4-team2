-- Backfill de origem_dado (migração 0004): o que o seed gravou (simulado = true) passa a
-- 'simulado'; o resto fica no padrão 'sistema'. Idempotente.
UPDATE "filiais" SET "origem_dado" = 'simulado' WHERE "simulado" AND "origem_dado" = 'sistema';--> statement-breakpoint
UPDATE "subunidades" SET "origem_dado" = 'simulado' WHERE "simulado" AND "origem_dado" = 'sistema';--> statement-breakpoint
UPDATE "condutores" SET "origem_dado" = 'simulado' WHERE "simulado" AND "origem_dado" = 'sistema';--> statement-breakpoint
UPDATE "veiculos" SET "origem_dado" = 'simulado' WHERE "simulado" AND "origem_dado" = 'sistema';--> statement-breakpoint
UPDATE "abastecimentos" SET "origem_dado" = 'simulado' WHERE "simulado" AND "origem_dado" = 'sistema';
