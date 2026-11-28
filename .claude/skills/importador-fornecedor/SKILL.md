---
name: importador-fornecedor
description: Adiciona ou ajusta importação de dados de fornecedor em packages/integrations, como layout CSV ou Excel de rastreador (Mobi7, SigaSul ou outro), fatura de locadora, multas ou mudança no contrato da API Prime e no mock dela. Use quando um dado externo precisa entrar no sistema validado com zod e com prévia de erros.
---

# Importador de fornecedor

> Nomes em inglês: app, pacote e pasta nova (`apps/agent`, `packages/integrations`); kebab-case no monorepo, snake_case em pacote Python. Funções, textos de tela e regras de negócio seguem em pt-BR.

## Rastreador novo (telemetria em CSV)

1. Em `src/csv/telemetria.ts`: id novo em `FORNECEDORES_RASTREADOR` e item em `MAPEAMENTOS`
   (delimitador, `formatoNumero`, nomes exatos das colunas).
2. Fixture `src/csv/__fixtures__/<fornecedor>.csv` com linhas válidas **e** inválidas (placa
   ruim, data ruim, odômetro final menor que o inicial). Só dados simulados.
3. Testes em `telemetria.test.ts`: quantos válidos, `erros[].linha` com as mensagens e coluna
   obrigatória ausente.

## Outro tipo de arquivo (fatura, multa, NF)

- Módulo novo `src/csv/<tipo>.ts` no mesmo formato: mapeamento por fornecedor → zod por linha
  → `ResultadoImportacao<T>` (`validos`, `erros: [{ linha, mensagens }]`, `totalLinhas`).
- Reaproveite `parseDataHora` (fuso de MT) e `parseNumero` (pt-BR ou en).
- Exporte em `src/index.ts`. Cobertura mínima de 80 %.
- Excel: converta para linhas e use o mesmo validador. Pergunte antes de adicionar
  dependência.

## API Prime

Mude juntos `src/prime/prime.schema.ts` (zod + `PrimeClient`), `http-client.ts`,
`mock-client.ts` e `infra/prime-mock/server.mjs`. A resposta da API passa pelo schema antes de
sair do client. Teste HTTP com `fetch` falso (`vi.fn`), sem rede.

## Na hora de gravar (backend)

- Mostre a prévia de erros e peça confirmação antes de gravar (R7, R10).
- Grave só os `validos` e registre no `audit_log`: `acao: 'importacao.csv'`,
  `origem: 'importacao'` e o resumo (`totalLinhas`, quantos válidos, quantos erros).
