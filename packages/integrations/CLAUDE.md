# packages/integrations · Prime e importadores

Adapta o mundo externo ao domínio. Tudo que vem de API ou arquivo passa por zod antes de sair
daqui (R7). Este pacote não grava no banco; quem grava é o backend (ADR 0002).

- Prime: contrato em `src/prime/prime.schema.ts` (zod + interface `PrimeClient`), com
  `HttpPrimeClient` e `InMemoryPrimeClient`. O mock HTTP `infra/prime-mock/server.mjs` segue o
  mesmo contrato: mude os quatro juntos.
- F04: bloqueio feito pela regra leva o prefixo `[checklist]` no motivo; bloqueio manual nunca
  é liberado automaticamente.
- CSV sem API (Mobi7, SigaSul): `MAPEAMENTOS` em `src/csv/telemetria.ts`. Rastreador novo =
  item novo no mapeamento + fixture em `__fixtures__/` + testes. Os layouts são provisórios.
- Planilhas do cliente (.xlsx, `exceljs`) em `src/planilhas/`: `lerXlsx` vira matriz por aba
  e cada layout (`relacao-veiculos.ts`, `custo-operacional.ts`) valida a matriz, com erro por
  aba e linha. Grafia nova (cidade, departamento, tipo de frota) = linha em `normalizar.ts`.
  Testes geram o .xlsx sintético em `__fixtures__/xlsx.ts`; a planilha real nunca entra.
- Importação devolve `{ validos, erros: [{ linha, mensagens }], totalLinhas }` para a prévia de
  erros na tela; linha inválida nunca é gravada.
- Export do Prime (RPA): `src/prime-export/` lê veículos, condutores, abastecimentos e preços da
  rede, `anonimizar.ts` pseudonimiza (HMAC, chave por parâmetro; é pseudônimo, não dado anônimo)
  e `varredura.ts` acha nome/documento/placa originais em texto livre. Erro e aviso citam a
  coluna, nunca o valor da célula. Fixtures sintéticas em `src/prime-export/__fixtures__/`.
- Data sem fuso é de Mato Grosso (`FUSO_MT`, -04:00); número em formato pt-BR ou en conforme o
  fornecedor (`parseNumero`).
- Fixtures só com dados simulados: nada de placa, CPF ou nome real.
- HTTP em teste: `fetch` falso com `vi.fn` (veja `src/prime/http-client.test.ts`), sem rede.
- Cobertura mínima de 80 %.

Skill: `importador-fornecedor`.
