-- Backfill de veiculos_chaves (migração 0006): a chave_anonima de cada veículo já importado do
-- Prime vira a primeira chave dele, para a próxima carga achar o veículo por ela. Idempotente.
INSERT INTO "veiculos_chaves" ("chave", "veiculo_id", "tipo")
SELECT "chave_anonima", "id", 'placa' FROM "veiculos" WHERE "chave_anonima" IS NOT NULL
ON CONFLICT ("chave") DO NOTHING;
