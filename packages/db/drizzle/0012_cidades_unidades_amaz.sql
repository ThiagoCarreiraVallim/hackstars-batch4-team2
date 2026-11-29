-- Cidade das unidades AMAZ da Amazônia (cliente, 29/11). Espelha CIDADES_UNIDADES de
-- packages/domain/src/regras/unidades.ts. Idempotente: só toca filial com cidade vazia ou
-- "Não informada" (cidade corrigida à mão fica); o código é o início de unidade_prime
-- ("AMAZ03", "AMAZ03 - SERVICOS").
UPDATE "filiais" AS f
SET "cidade" = m."cidade", "uf" = 'MT', "atualizado_em" = now()
FROM (VALUES
  ('AMAZ01', 'Lucas do Rio Verde'),
  ('AMAZ02', 'Nova Mutum'),
  ('AMAZ03', 'Sorriso'),
  ('AMAZ04', 'Sinop'),
  ('AMAZ05', 'Matupá'),
  ('AMAZ06', 'Alta Floresta'),
  ('AMAZ12', 'Ipiranga do Norte'),
  ('AMAZ13', 'Tapurah'),
  ('AMAZ14', 'Porto dos Gaúchos')
) AS m("codigo", "cidade")
WHERE substring(upper(f."unidade_prime") FROM '^\s*([A-Z]+[0-9]+)') = m."codigo"
  AND (trim(f."cidade") = '' OR lower(trim(f."cidade")) = lower('Não informada'));
