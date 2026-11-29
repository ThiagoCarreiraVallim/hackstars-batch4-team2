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
  erros na tela; linha inválida nunca é gravada. Planilhas (`ResultadoPlanilha`) devolvem também
  `avisos: string[]` (coluna ou linha desconhecida, unidade inexistente...): aviso não bloqueia.
- Colunas esperadas (`COLUNAS_ESPERADAS` em `planilhas/modelos.ts`, mostrada na tela com o
  "Baixar modelo" de `gerarModeloPlanilha`; nomes comparados com `chave()`). Coluna obrigatória
  ausente = erro na linha do cabeçalho e nada daquela aba é lido.

  | Fonte                                      | Arquivo                                              | Obrigatórias                                                          | Opcionais                                                                                        | Coluna desconhecida           |
  | ------------------------------------------ | ---------------------------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ----------------------------- |
  | `planilha_frota` (`relacao-veiculos.ts`)   | `.xlsx`, uma aba por empresa, cabeçalho nas 15 1ªs   | PLACA, FILIAL ("Cidade - Departamento"), TIPO FROTA                   | CONDUTOR/MOTORISTA, CNH, VALIDADE, USO, MARCA, MODELO, ANO                                       | aviso `coluna ignorada`       |
  | `planilha_orcamento` (`custo-operacional`) | `.xlsx`, blocos por mês                              | mês, linha de áreas, seções CARTÃO/Outros abast./LOCADORAS/MANUTENÇÃO | linha `P R D` (P = previsto, R = realizado; sem ela, `valores` diz o que é)                      | aviso `coluna/linha ignorada` |
  | `planilha_pessoas` (`base-pessoas.ts`)     | `.xlsx`, 1ª aba, cabeçalho nas 15 1ªs                | NOME, UNIDADE                                                         | SETOR, CARGO, CATEGORIA CNH, VALIDADE CNH, SITUAÇÃO/ATIVO, CELULAR, CPF, MATRÍCULA/REGISTRO, CNH | descartada sem ler + aviso    |
  | `planilha_unidades` (`unidades.ts`)        | `.csv` `;` UTF-8 (BOM opcional) ou 1ª aba de `.xlsx` | `unidade;cidade;uf`                                                   | —                                                                                                | aviso `coluna ignorada`       |

- Base de pessoas: cada linha é pseudonimizada logo depois de lida, antes de validar, com o
  `Anonimizador` do export do Prime (chave por parâmetro; sem chave a API nem lê o arquivo).
  Nome, celular (DDI 999) e CNH viram fictícios; CPF só gera a chave e nunca sai. Chave:
  `identificador('pessoa', 'cpf:<11 dígitos>')` (igual ao `importar:prime`), senão
  `base:<empresa>:<matrícula>`, senão `base:<empresa>:<código da unidade>:<nome>` com aviso.
  Ficam reais: unidade, setor, cargo, categoria/validade da CNH e situação. Erro cita a
  coluna, nunca o valor. Unidades AMAZ07 a AMAZ11 não existem: linha ignorada com aviso.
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
