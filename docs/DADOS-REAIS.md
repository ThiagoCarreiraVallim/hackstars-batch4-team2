# Dados reais do Prime: mapa, lacunas e carga pseudonimizada

> Base: o perfil campo a campo do export do Prime da menor das 3 empresas (66 veículos, 41
> condutores, ~1.900 abastecimentos em 23 meses), sem nenhum valor pessoal. As outras duas
> empresas são cerca de 8 vezes maiores. O perfil não é versionado; os arquivos reais nunca
> entram no repositório, em teste, em fixture nem em commit.

## 1. O que o Prime entrega

O RPA (`apps/rpa-prime`) grava, por empresa, uma pasta com esta estrutura:

| Arquivo                                          | Conteúdo                                                                                            |
| ------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| `json/veiculo.json`                              | Lista de veículos (~70 campos por veículo).                                                         |
| `json/condutor.json`                             | Lista de condutores (~26 campos).                                                                   |
| `json/abastecimentos_AAAA-MM-DD_AAAA-MM-DD.json` | Um por mês: `{ cliente, relatorio, data, url, tabelas: [{ linhas }] }`, cada linha é uma transação. |
| `precos_rede/AAAA-MM-DD[/HHMM]/precos_rede.json` | Tabela "Preços da Rede" (~100 postos): matriz com cabeçalho na 1ª linha.                            |
| `veiculos/AAAA-MM-DD/veiculos.csv`               | Os mesmos veículos do JSON, em CSV (UTF-16 no original, cópia UTF-8).                               |
| `Prime <código> <nome> <período>.xlsx`           | Abas Abastecimentos, Veiculos e Condutores com as mesmas colunas dos JSON.                          |

O importador lê só os JSON. O `.xlsx` e o `.csv` trazem as mesmas colunas e ficam de fora para
não ter duas fontes da mesma coisa. Se um dia só houver o `.xlsx`, `objetosDeMatriz` (em
`packages/integrations/src/prime-export/normalizar.ts`) converte a aba lida por `lerXlsx` no
mesmo formato de linha que os leitores aceitam.

Formatos que o leitor normaliza:

- número com vírgula decimal em texto (`"312,45"`, `"6,29000000000001"`);
- km em texto (`"45210"`); km `0` vira "sem km";
- data `dd/mm/aaaa [hh:mm:ss]` sem fuso, tratada como Mato Grosso (-04:00); nascimento e
  emissão da CNH vêm em ISO sem fuso (`1990-05-17T00:00:00`);
- `01/01/2300` (e qualquer ano a partir de 2200) significa "sem data" e vira `null`;
- `INDISPONIVEL`, vazio, `-` e `--` viram `null`;
- placa nos formatos `AAA-9999` e `AAA9A99`, gravada sem hífen;
- CNH e CPF sem os zeros à esquerda (CNH de 6 ou 9 dígitos) são completados até 11;
- nomes de coluna com ou sem acento (`ENDEREÇO`/`ENDERECO`) são a mesma coluna.

Valor de enumeração que não conhecemos não derruba a carga: vira aviso com o nome da coluna,
sem o valor (ex.: `tipo_veiculo desconhecido: gravado sem tipo`), e o campo fica `null`. Valor
acima do que a coluna do banco aceita (km/l, CO₂, preço por litro, km, tanque) também vira
`null` com aviso; litros e valor acima do limite viram erro da linha. Linha que não dá para gravar
(placa inválida, data inválida, produto sem combustível conhecido, status desconhecido) vai
para `importacoes.erros` com arquivo e número da linha, sem repetir o valor do campo.

## 2. Mapa campo real → nosso modelo

### 2.1 Empresa, unidade e subunidade

| Prime                                                                          | Nosso modelo                                                       | Observação                                                                                                                                                                                                                                 |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| código do cliente (o `--empresa` do CLI)                                       | `empresas.codigo_prime`                                            | Liga o código à empresa do grupo (`--grupo` na 1ª carga). O código não fica no repositório.                                                                                                                                                |
| `unidade` (veículo), `nm_unidade` (condutor)                                   | `filiais` com `unidade_prime` = texto do Prime                     | Único por (empresa, unidade). `nome` = texto do Prime; `cidade` por `cidadeDaUnidade` (unidades AMAZ), senão "Não informada"; cidade já informada não é sobrescrita. AMAZ07 a AMAZ11 não existem: aviso, e a linha vai para `SEM UNIDADE`. |
| `subunidade`, `nm_subunidade`, `centroDeCustoVeiculo`, `centroDeCustoCondutor` | `subunidades` tipo `centro_custo`, código `prime:<empresa>:<nome>` | `filial_id` = a unidade da linha. O veículo aponta em `veiculos.centro_custo_id`, a pessoa em `condutores.subunidade_id`.                                                                                                                  |
| sufixo da subunidade (`... - SERVICOS`, `...-PECAS`, `... COMERCIAL`)          | `veiculos.departamento_id`                                         | Pela tabela de `normalizarDepartamento`. `DIRETORIA` vira Administrativo (cliente, 29/11). Sufixo desconhecido deixa sem departamento.                                                                                                     |
| sem unidade                                                                    | filial `SEM UNIDADE (Prime)` da empresa                            | Para não perder a linha.                                                                                                                                                                                                                   |

Os nomes do Prime são irregulares (`X01  SERVICOS`, `X01 - SERVICOS` e `X0R2 - PECAS`
convivem). Guardamos o texto como veio, só com espaços normalizados; juntar grafias é uma
decisão de negócio (seção 7).

### 2.2 Veículo (`json/veiculo.json` → `veiculos`)

| Prime                                                                                                                                                                                                                                                                                                                    | Coluna                                                                         | Regra                                                                                                                                                      |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `cod_veiculo`                                                                                                                                                                                                                                                                                                            | `codigo_prime`                                                                 | Único por empresa. A carga só casa por código com veículo `prime_anonimizado` (nunca com o seed ou a tela).                                                |
| `placa_veiculo`                                                                                                                                                                                                                                                                                                          | `placa` (fictícia), `chave_anonima` e `veiculos_chaves`                        | HMAC da placa no formato Mercosul (AAA9999 e AAA9A99 dão a mesma chave), da placa como veio, do chassi e do RENAVAM. Troca de placa não perde o histórico. |
| `ma_veiculo`, `mo_veiculo`                                                                                                                                                                                                                                                                                               | `marca`, `modelo`                                                              | Vazio vira "Não informada/o".                                                                                                                              |
| `ano_veiculo` (`2020/2021`, `2020`, `INDISPONIVEL`)                                                                                                                                                                                                                                                                      | `ano` (agora pode ser null)                                                    | Ano do modelo (o segundo).                                                                                                                                 |
| `tipo_veiculo`                                                                                                                                                                                                                                                                                                           | `tipo` e `tipo_prime` (cru)                                                    | MOTO→moto, PASSEIO→carro, UTILITARIO→caminhonete, PESADO→caminhao, LEVE→sem tipo (ambíguo).                                                                |
| `combustivel`                                                                                                                                                                                                                                                                                                            | `combustivel`                                                                  | FLEX, GASOLINA, ALCOOL→etanol, DIESEL; TODOS→null (sem restrição).                                                                                         |
| `cap_tanque_veiculo`                                                                                                                                                                                                                                                                                                     | `capacidade_tanque_l`                                                          | 0 vira null (aí vale `tanques_modelo`).                                                                                                                    |
| `km_veiculo`                                                                                                                                                                                                                                                                                                             | `km_atual`                                                                     |                                                                                                                                                            |
| `chassi_veiculo`, `renavam_veiculo`                                                                                                                                                                                                                                                                                      | `chassi`, `renavam` (fictícios)                                                |                                                                                                                                                            |
| `nm_cartao_veiculo`                                                                                                                                                                                                                                                                                                      | `cartao_final`                                                                 | Só os 4 últimos dígitos saem do leitor.                                                                                                                    |
| `vloc_veiculo`                                                                                                                                                                                                                                                                                                           | `vinculo_prime` (`proprio`, `locado`, `emprestado`)                            | PROPRIO cria contrato `proprio` se o veículo não tem contrato. LOCADO não diz a locadora: não cria contrato.                                               |
| `prefixo_veiculo`                                                                                                                                                                                                                                                                                                        | `prefixo`                                                                      |                                                                                                                                                            |
| `saldo_contratado_veiculo`, `saldo_restante_veiculo`                                                                                                                                                                                                                                                                     | `saldo_contratado`, `saldo_restante`                                           | Saldo do cartão no ciclo; 0 contratado = sem limite.                                                                                                       |
| `status_veiculo`                                                                                                                                                                                                                                                                                                         | `situacao` (`ativo`/`inativo`)                                                 | Premissa: 1 = ativo, 0 = inativo (seção 7). Não rebaixa `manutencao`/`sinistrado` para `ativo`.                                                            |
| `data_cadastro_veiculo`                                                                                                                                                                                                                                                                                                  | início do contrato próprio criado                                              |                                                                                                                                                            |
| `cod_master_veiculo`, `cod_unidade_veiculo`, `cod_unidade2_veiculo`, `cod_unidade_manutencao`, `cod_modelo_veiculo`, `tipocomb_veiculo`, `controle_tipo_veiculo`, `controle_intervalo_veiculo`, `bloqueia_tanque_veiculo`, `liberaVeiculo`, `status_veiculo`, `tipo_qtde_abastecimentos`, `valor_veiculo`, `cor_veiculo` | `dados_prime` (jsonb)                                                          | Controles do Prime sem uso direto ainda; nenhum é dado pessoal.                                                                                            |
| —                                                                                                                                                                                                                                                                                                                        | `origem_dado = 'prime_anonimizado'`, `simulado = false`, `prime_atualizado_em` |                                                                                                                                                            |

### 2.3 Condutor (`json/condutor.json` → `condutores`)

| Prime                                            | Coluna                                            | Regra                                                                      |
| ------------------------------------------------ | ------------------------------------------------- | -------------------------------------------------------------------------- |
| `reg_condutor`                                   | `codigo_prime`                                    | Único por empresa: (`empresa_id`, `codigo_prime`).                         |
| `cpf_condutor` (ou, sem CPF, empresa + registro) | `chave_anonima` (HMAC)                            | Identifica a pessoa entre empresas e cargas.                               |
| `nm_condutor`                                    | `nome` (fictício)                                 |                                                                            |
| `cpf_condutor`                                   | `cpf` (fictício, DV válido; agora pode ser null)  | 1 de 41 condutores não tem CPF no Prime.                                   |
| `cnh_condutor`                                   | `cnh` (fictícia, 11 dígitos)                      | Sem CNH a linha vira erro (a coluna é obrigatória).                        |
| `cat_condutor`                                   | `cnh_categoria`                                   | Real (A, B, AB, D, AE...).                                                 |
| `val_condutor`                                   | `cnh_validade` (agora pode ser null)              | Real: alimenta o alerta de vencimento.                                     |
| `tel_condutor`                                   | `telefone` (fictício, DDI 999)                    | O DDI 999 não é atribuído: o agente nunca manda mensagem a um número real. |
| `email_condutor`                                 | `email` (fictício, `@anonimo.invalid`)            |                                                                            |
| `cargo`                                          | `cargo`                                           |                                                                            |
| `nm_unidade`, `nm_subunidade`                    | `filial_id`, `subunidade_id`                      |                                                                            |
| `status_condutor`, `id_status`                   | `ativo`                                           | Premissa: qualquer um dos dois em 0 = inativo.                             |
| —                                                | `empresa_id`, `origem_dado = 'prime_anonimizado'` |                                                                            |

### 2.4 Abastecimento (`json/abastecimentos_*.json` → `abastecimentos`)

| Prime                                                                          | Coluna                                                              | Regra                                                                                                                                                                                               |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `codAbastecimento`                                                             | `transacao_prime_id` = `prime:<empresa>:<cod>`                      | Chave do upsert.                                                                                                                                                                                    |
| `data` + `hora`                                                                | `ocorrido_em`                                                       | Fuso de MT.                                                                                                                                                                                         |
| `placa`                                                                        | `veiculo_id`                                                        | Por `veiculos_chaves`: placa nos dois formatos, depois chassi e RENAVAM. Só se nada casar (veículo que saiu do Prime), cria o veículo `inativo` com os dados da própria linha.                      |
| `registroCondutor` (ou CPF)                                                    | `condutor_id`                                                       | Pelo registro da carga ou pela chave. Pessoa que não está no cadastro é criada `ativo = false` se a linha tem nome e CNH; senão a transação fica sem condutor.                                      |
| `posto`, `Cidade`                                                              | `posto`, `cidade`                                                   | Texto como veio.                                                                                                                                                                                    |
| `CNPJ`, `posto_razao`, `endereco`, `Bairro`, `estado`, `latitude`, `longitude` | `postos` (por CNPJ) e `abastecimentos.posto_id`                     |                                                                                                                                                                                                     |
| `quantidadeLitros`, `valor`, `valorLitro`                                      | `litros`, `valor`, `preco_litro`                                    |                                                                                                                                                                                                     |
| `kmAtual`, `kmAnterior`                                                        | `km`, `km_anterior`                                                 | 0 vira null.                                                                                                                                                                                        |
| `combustivel` (produto)                                                        | `combustivel` e `produto_prime` (cru)                               | DIESEL S10→diesel, GASOLINA ADITIVADA→gasolina, ALCOOL→etanol. Produto sem combustível (ex.: ARLA) vira erro da linha.                                                                              |
| `status`                                                                       | `status`                                                            | OK→aprovado, BLOQUEADA→recusado.                                                                                                                                                                    |
| `ParametroBloqueio`                                                            | `mensagem_prime` (cru), `codigo_bloqueio`, `motivo_recusa` (rótulo) | `classificarBloqueioPrime` (domain): `media_km`, `venda_cancelada`, `condutor_nao_autorizado`, `combustivel_nao_autorizado`, `capacidade_tanque`, `outro`. O texto chega cortado em ~25 caracteres. |
| `TipoVenda`                                                                    | `tipo_venda_prime`                                                  | TEF, POS_NOVO, CANCELADO, ERRO nnnn.                                                                                                                                                                |
| `KmHoraPorLitro`                                                               | `km_por_litro_prime`                                                | Para comparar com o nosso cálculo.                                                                                                                                                                  |
| `EmissaoCO2`                                                                   | `emissao_co2_kg`                                                    |                                                                                                                                                                                                     |
| `numeroCartao`                                                                 | `cartao_final`                                                      | 4 últimos.                                                                                                                                                                                          |

### 2.5 Preços da rede (`precos_rede.json` → `postos` + `precos_postos`)

| Prime                                                                           | Coluna                               | Regra                                                                             |
| ------------------------------------------------------------------------------- | ------------------------------------ | --------------------------------------------------------------------------------- |
| `CNPJ`                                                                          | `postos.cnpj`                        | Chave do posto.                                                                   |
| `POSTO`, `ENDEREÇO`, `CIDADE`, `TELEFONE`, `STATUS`, `HORARIO DE FUNCIONAMENTO` | `postos.*`                           | Completa o que o abastecimento não traz (e vice-versa).                           |
| `GASOLINA`, `ALCOOL`, `DIESEL`, `DIESEL S10`                                    | `precos_postos` (`produto`, `preco`) | Preço 0,000 = não vende, não grava.                                               |
| `DATA ATUALIZAÇÃO POSTO`                                                        | `precos_postos.atualizado_em`        | Único por (posto, produto, `atualizado_em`): coletar 3 vezes por dia não duplica. |
| campo `data` do JSON (ou a pasta)                                               | `precos_postos.coletado_em`          |                                                                                   |

## 3. O que descartamos e por quê

| Campo                                                                                                                                                                                                                                                                                                                               | Por quê                                                                                |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `nm_cartao_auxiliar_veiculo` e o número completo do cartão                                                                                                                                                                                                                                                                          | Minimização (LGPD/segurança): basta o final para conferir.                             |
| `rg_condutor`, `dtnasc_condutor`, `dt_emissao_cnh`                                                                                                                                                                                                                                                                                  | Nenhuma tela usa. O leitor pseudonimiza e o banco não grava.                           |
| `obs_condutor`                                                                                                                                                                                                                                                                                                                      | Texto livre que pode ter dado pessoal.                                                 |
| `local_insercao_condutor`, `tipo_condutor`, `tp_restricao`, `controle_intervalo_abastecimento`, `und_condutor`, `und2_condutor`, `dt_cadastro_condutor`                                                                                                                                                                             | Controles internos do Prime sem uso; a unidade já vem pelo nome.                       |
| `condutor`, `cpfcondutor`, `cnhcondutor` do abastecimento                                                                                                                                                                                                                                                                           | Usados só para achar a pessoa (pseudonimizados); a pessoa fica em `condutores`.        |
| `ipva_veiculo`, `seguro_veiculo`, `ipva_ativo_veiculo`, `seguro_ativo_veiculo`                                                                                                                                                                                                                                                      | 63 de 66 vazios e os 3 restantes com 01/01/2300: o Prime não controla IPVA nem seguro. |
| `kgGEE_km`, `mediakm_*`, `bloqueiamediakm_veiculo`, `limite_transacao_veiculo`, `qtdMaxTransacao`, `valorMaxTransacao`, `valorTotal*`, `valorUltimoAjuste`, `qtde_*`, `comb_primario`, `limite_comb_secundario`, `saldo_*manut*`, `controle_tipo_veiculo_manut`, `veiculo_provisorio`, `bloqueia_km_veiculo`, `id_status` (veículo) | Um único valor em todos os veículos (zero ou constante): não informam nada.            |
| `UltimaRevisao`, `dataInativarVeiculo`, `dataReativarVeiculo`, `dataUltimoAjuste`, `base_veiculo`, `nome_cidade`, `Sexo`, `matricula_condutor`, `cod_cliente`, `data_atualizacao_km`, `baseVeiculo`, `motorizacao`                                                                                                                  | Sempre vazios no perfil.                                                               |
| `condutores_liberados_veiculo`                                                                                                                                                                                                                                                                                                      | Só um número, sem a lista de condutores.                                               |
| `cod_cidade`                                                                                                                                                                                                                                                                                                                        | Código sem tabela de cidades no export.                                                |
| `cod_terminal`, `tipo_servico`, `UltimaObservacaoAbastecimento`, `nomeServico`                                                                                                                                                                                                                                                      | Terminal da maquininha, constante, sempre " - ", e igual ao produto.                   |
| `TipoFrota`, `cor`, `ano_veiculo`, `capacidade_tanque` do abastecimento                                                                                                                                                                                                                                                             | Repetem o cadastro do veículo.                                                         |
| `GASOLINA ANP`, `ALCOOL ANP`, `DIESEL ANP`, `DIESEL S10 ANP`, `DATA ATUALIZAÇÃO ANP`, `LAVAGEM SIMPLES`, `LAVAGEM COMPLETA`                                                                                                                                                                                                         | Zerados, `--` ou valor sem sentido (3000,000).                                         |

## 4. Pseudonimização (sempre) e LGPD

`criarAnonimizador(chave)` em `packages/integrations/src/prime-export/anonimizar.ts` (função
pura, testada) faz pseudonimização determinística com HMAC-SHA256 e a chave secreta
`PRIME_ANONIMIZACAO_CHAVE` (32+ caracteres). A mesma pessoa, placa ou documento vira sempre o
mesmo fictício, entre arquivos e entre execuções, desde que a chave seja a mesma.

### 4.1 O que isso é para a LGPD

É **pseudonimização** (LGPD art. 13 §4), não anonimização (art. 5º, III e art. 12):

- o banco continua tendo **dado pessoal**. Cada pseudônimo corresponde a uma pessoa real e o
  resto da linha (unidade, cargo, km, horários, postos) segue real; com informação de fora dá
  para reidentificar. Valem as regras de dado pessoal: base legal, finalidade, acesso mínimo,
  máscara de CPF/CNH (R1), `audit_log` e direitos do titular;
- **quem tiver a chave consegue reverter**: o CPF tem só 10⁹ combinações (9 dígitos + DV) e
  a placa menos que isso; com a chave, calcular o HMAC de todas e comparar leva minutos. Por isso a
  chave fica num **cofre** (ex.: AWS Secrets Manager), fora do servidor do banco, nunca em
  código, `.env` versionado, log ou chat, e só a pessoa que roda a carga tem acesso;
- perder a chave não apaga nada: só faz a próxima carga criar outro conjunto de fictícios;
- os nomes `PRIME_ANONIMIZACAO_CHAVE`, `anonimizar*` e o valor de enum
  `origem_dado = 'prime_anonimizado'` ficaram da primeira versão para não mexer em migração e
  configuração. Leia sempre como "pseudonimizado".

### 4.2 O que vira fictício

| Dado                       | Vira                                                            |
| -------------------------- | --------------------------------------------------------------- |
| Nome                       | Nome brasileiro fictício (prenome + 2 sobrenomes de uma lista). |
| CPF                        | CPF fictício com dígito verificador válido.                     |
| CNH                        | 11 dígitos fictícios.                                           |
| RG                         | Mesmo tamanho, dígitos fictícios (não é gravado).               |
| Nascimento, emissão da CNH | Deslocados de 1 a 180 dias (não são gravados).                  |
| Telefone                   | `999` + DDD + 9 dígitos: DDI 999 não existe, nunca é de alguém. |
| E-mail                     | `pessoa.<hash>@anonimo.invalid` (domínio reservado).            |
| Cartão                     | Só os 4 últimos dígitos (já no leitor).                         |
| Chassi                     | Mesmo fabricante (3 primeiros caracteres), resto fictício.      |
| RENAVAM                    | 11 dígitos fictícios com dígito verificador válido.             |
| Placa                      | Placa fictícia válida no mesmo formato (antigo ou Mercosul).    |

Ficam reais: km, litros, valores, datas e horas das transações, combustível, marca, modelo,
tipo, unidades e subunidades, postos (CNPJ, endereço, telefone: são empresas) e preços.

### 4.3 Texto livre

Prefixo, unidade, subunidade, centro de custo, cargo, categoria da CNH, marca, modelo, tipo de
venda, produto, os controles de `dados_prime` e o `ParametroBloqueio` que o Prime não
classifica são digitados pelo cliente e às vezes trazem o nome do condutor ou a placa. Antes de
gravar, `prepararCargaPrime` junta os valores pessoais **originais** da carga (nomes completos
e partes com 4+ letras, CPF com e sem máscara, CNH, RG, telefone com e sem DDD, e-mail, cartão
completo, placa nos dois formatos, chassi, RENAVAM) e procura cada um nesses textos, sem
diferenciar caixa nem acento (`varredura.ts`). Campo em que achou vira `null`, com aviso que
cita só a coluna; `--validar` lista quantos campos de cada coluna foram limpos. Postos e preços
ficam fora: são dados de empresa da rede do Prime, e nomes como "Posto São José" dariam falso
positivo com quem se chama José.

### 4.4 O que garante que nada pessoal vaza

- o CLI aborta sem a chave; não existe opção para carregar sem pseudonimizar;
- `prepararCargaPrime` pseudonimiza logo depois de ler cada arquivo; o banco, os erros e o log
  recebem só o resultado pseudonimizado e o texto livre já varrido;
- erros e avisos citam a coluna, nunca o valor da célula;
- erro do Postgres sai só com o código SQLSTATE e a constraint (`mensagemDeFalha`): no drizzle
  0.45 a `message` do erro traz o SQL e os parâmetros da linha e nunca é impressa;
- o `audit_log` guarda contagens e, nas mudanças de cadastro, só nomes de campo e ids;
- placa e pessoa são achadas pela chave (HMAC), não pelo valor real;
- a API só mostra `prime.codigo` (o `cod_veiculo`, que liga ao cadastro real no Prime) a quem
  tem o escopo `dados_pessoais:ler`;
- num banco com dado do Prime, a API recusa (409) a planilha "Relação de veículos", que traz
  placa e CNH reais;
- colisão de fictício (rara) é resolvida com reservas calculadas na leitura (4 por placa e
  por CPF).

## 5. Como carregar

Pré-requisitos: banco migrado (`pnpm db:migrate`), o seed simulado já rodado com a versão
atual (o deploy roda a cada vez; ele move os códigos do seed para a faixa reservada) e a pasta
da empresa no disco local.

```bash
# 1ª carga de um código Prime: diga a que empresa do grupo ele pertence
PRIME_ANONIMIZACAO_CHAVE=... DATABASE_URL=postgres://... \
  pnpm --filter @frota/db importar:prime -- --dir ./export/<pasta> --empresa <código> --grupo tratormaq

# cargas seguintes (o código já está ligado à empresa)
pnpm --filter @frota/db importar:prime -- --dir ./export/<pasta> --empresa <código>

# só ler, validar, pseudonimizar e varrer o texto livre, sem gravar
pnpm --filter @frota/db importar:prime -- --dir ./export/<pasta> --empresa <código> --validar
```

- Uma transação só por carga: se algo falha no banco, nada é gravado.
- Idempotente: rodar de novo com os mesmos arquivos atualiza (veículo pelas chaves e pelo
  código, condutor pela chave e pelo código, transação pelo `codAbastecimento`, posto pelo CNPJ,
  preço pela data do posto).
- Só lê `json/` (sem subpastas: uma cópia antiga numa subpasta duplicaria transações). Com
  `veiculo.json` e `veiculos.json` juntos, vale o mais recente. A mesma transação em dois
  arquivos fica com a do arquivo mais novo (aviso com a contagem).
- Casar por `codigo_prime` só vale para registro `prime_anonimizado`; o seed usa códigos a
  partir de 9.000.000 (`CODIGO_PRIME_SEED`). Registro de outra origem achado pela chave (ex.:
  alguém trocou a origem na tela) é ligado às transações, mas nada nele é alterado. Unidade com
  o mesmo nome de uma filial simulada aborta a carga (dado real nunca entra em filial do seed).
- `km_atual` só sobe (`greatest`): um km lançado depois no app não volta para o do Prime.
- Mudança de cadastro (situação, filial, centro de custo, vínculo, placa trocada no Prime...)
  vai para o `audit_log` como `veiculo.atualizado`/`condutor.atualizado`, origem `importacao`,
  com o nome dos campos e só ids/enums como valor.
- Registra uma linha em `importacoes` (fonte `prime`, totais, até 500 erros e 500 avisos;
  `linhas_validas` já desconta repetidas e puladas) e um `importacao.prime` no `audit_log` com
  as contagens.
- Saída: só contagens (lidos, novos, atualizados, só no histórico, preservados, com erro,
  repetidos, avisos, campos limpos por coluna). Erro do banco: só código e constraint.
- Volume: ensaio local com export sintético de 500 veículos, 330 condutores e 20.700
  transações em 23 arquivos levou ~17 s (transações em lotes de 500).
- Veículo ou condutor que já pertence a outra empresa do grupo (ex.: veículo EMPRESTADO) fica
  na empresa original; as transações desta empresa são ligadas a ele.

Para ensaiar sem dado real, `packages/db/src/__fixtures__/prime-export.ts`
(`escreverExportSintetico`) gera uma pasta sintética no mesmo layout. Rode só contra o banco
local do docker-compose. Os testes da gravação (`importar-prime-gravar.test.ts`) criam um banco
descartável no servidor de `DATABASE_URL_TESTE`; na CI o job `ci` sobe um Postgres para isso.

## 6. Lacunas

### 6.1 O que as telas e funcionalidades assumem e o Prime não traz

| Funcionalidade                             | Esperado                             | No Prime                     | O que a tela faz agora                                                                                                                                       |
| ------------------------------------------ | ------------------------------------ | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| F01 Ficha, filial                          | Cidade da filial                     | Só o nome da unidade         | Unidades AMAZ com a cidade do mapa `CIDADES_UNIDADES` (`packages/domain`); as demais ficam "Não informada" até alguém mapear.                                |
| F01 Ficha, contrato                        | Locadora, valor, fim, franquia       | Só próprio/locado/emprestado | Próprio vira contrato; locado fica sem contrato ("contrato não informado"). A locadora segue vindo da planilha "Relação de veículos" (importador existente). |
| F01 Ficha, condutor fixo                   | Quem está com o veículo              | Não há vínculo fixo          | Veículo do Prime entra como uso coletivo; posse vem do checklist e do agente.                                                                                |
| F03/F04 Checklist e bloqueio por checklist | Checklist semanal                    | Não é dado do Prime          | Segue nosso (PWA e WhatsApp). O export não mostra bloqueio manual do cartão, só as regras do Prime na transação.                                             |
| F05 Fechamento                             | Faturas, NF, pacote por filial       | Só as transações do cartão   | `total_prime` pode ser somado das transações; faturas e NF seguem simuladas e marcadas.                                                                      |
| F06 Conciliação de km                      | Km do rastreador e km faturado em OS | Só km do abastecimento       | Prime real; rastreador e OS seguem simulados e marcados.                                                                                                     |
| F07 Danos e dossiê                         | Fotos                                | Não                          | Sem mudança (vem do checklist).                                                                                                                              |
| F08 Chamados                               | Mensagens                            | Não                          | Sem mudança (WhatsApp).                                                                                                                                      |
| F09 Manutenção e pneus                     | Serviços, prestador, custo           | Campos de manutenção zerados | Estado vazio honesto com dado real; simulado na demo.                                                                                                        |
| F10 Multas e documentos                    | Multas, IPVA, CRLV                   | IPVA e seguro com 01/01/2300 | Estado vazio honesto com dado real; simulado na demo.                                                                                                        |
| F11 Painel                                 | km/l, R$/km, gasto                   | Sim (litros, valor, km)      | Calcula com o dado do Prime; "% checklist em dia" segue nosso.                                                                                               |
| F14 Regras de abastecimento                | Faixa de km/l por combustível        | `mediakm_*` zerados          | Segue a regra padrão do manual de bloqueios.                                                                                                                 |
| Orçamento                                  | Realizado do cartão por área         | Transações com subunidade    | Dá para somar por subunidade e mês; ainda não automatizado.                                                                                                  |
| Pessoa                                     | CPF sempre presente                  | 1 de 41 sem CPF              | Tela mostra "sem CPF"; API devolve `null`.                                                                                                                   |
| Veículo                                    | Ano sempre presente                  | `INDISPONIVEL` em alguns     | Tela mostra "ano não informado"; API devolve `null`.                                                                                                         |

### 6.2 O que o Prime traz e o que fazemos com isso

| Dado                                                                | Onde fica                                                                     | Onde aparece                                                                                                          |
| ------------------------------------------------------------------- | ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Postos (CNPJ, endereço, lat/long, horário)                          | `postos`                                                                      | API `GET /postos`; tela **Preços da rede**; posto na transação.                                                       |
| Preços da rede                                                      | `precos_postos`                                                               | API `GET /postos` (último preço por produto, `produto=` ordena do mais barato); tela **Preços da rede**.              |
| Bloqueio e motivo                                                   | `abastecimentos.status`, `codigo_bloqueio`, `motivo_recusa`, `mensagem_prime` | API `GET /abastecimentos` (filtros `status`, `codigo_bloqueio`, `posto_id`); aba **Abastecimentos (Prime)** da ficha. |
| Saldo contratado e restante do cartão                               | `veiculos.saldo_*`                                                            | API `GET /veiculos` (`prime`); card **Cadastro no Prime** da ficha.                                                   |
| Cartão (final)                                                      | `veiculos.cartao_final`, `abastecimentos.cartao_final`                        | Ficha.                                                                                                                |
| Unidade e subunidade                                                | `filiais.unidade_prime`, `subunidades`                                        | API `prime.unidade`/`prime.subunidade`; lista de veículos e ficha.                                                    |
| Vínculo próprio/locado/emprestado                                   | `veiculos.vinculo_prime`                                                      | API e ficha.                                                                                                          |
| Prefixo, tipo do Prime, controles                                   | `veiculos.prefixo`, `tipo_prime`, `dados_prime`                               | API; tela não mostra.                                                                                                 |
| CO₂, km/l do Prime, tipo de venda, km anterior, produto exato       | `abastecimentos.*`                                                            | API; tela não mostra ainda.                                                                                           |
| Cargo e categoria da CNH                                            | `condutores.cargo`, `cnh_categoria`                                           | Banco; tela não mostra ainda.                                                                                         |
| Intervalo mínimo entre abastecimentos e trava de tanque por veículo | `dados_prime`                                                                 | Poderia virar regra por veículo (F14); não usado.                                                                     |

As telas web ainda leem mocks (`apps/web/src/lib/dados`), agora no formato do real e com o
selo de simulado. A API já entrega os campos reais; a troca dos mocks pela API segue o plano
do ADR 0002.

## 7. Decisões que precisam de uma pessoa

1. Mapa unidade → cidade: respondido para a Amazônia em 29/11 (`CIDADES_UNIDADES`); falta
   Araguaia e Tratormáq, e saber se `X01  SERVICOS` e `X01 - SERVICOS` são a mesma unidade.
2. Confirmar no Prime o significado de `status_veiculo`, `status_condutor` e `id_status`
   (assumimos 0 = inativo).
3. Locadora dos veículos LOCADO: cruzar com a planilha "Relação de veículos" ou cadastrar.
4. ARLA e outros produtos sem combustível: hoje viram erro da linha. Precisamos de categoria
   própria (ex.: `arla`) para o orçamento?
5. Telas sem dado real (manutenção, multas, documentos, rastreador, faturas): manter simulado
   marcado na demo e estado vazio com dado real, ou esconder.
6. Quem guarda a `PRIME_ANONIMIZACAO_CHAVE` e em qual cofre (seção 4.1). Sem ela não dá para repetir a carga
   com os mesmos fictícios.
7. LEVE no `tipo_veiculo`: carro ou caminhonete?
8. A placa fictícia segue o formato válido e pode coincidir com a placa real de um terceiro
   (não achamos uma série oficialmente reservada). Se isso incomodar (ex.: alguém consultar a
   placa no Detran), escolher uma marcação visível ou uma série combinada com o cliente.

## 8. Onde está o código

| Parte                                                  | Caminho                                                                                           |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| Classificação do bloqueio, dígitos de CPF/CNPJ/RENAVAM | `packages/domain/src/regras/bloqueio-prime.ts`, `documentos.ts`                                   |
| Leitores e normalização                                | `packages/integrations/src/prime-export/`                                                         |
| Pseudonimização e varredura de texto livre             | `packages/integrations/src/prime-export/anonimizar.ts`, `varredura.ts`                            |
| Pasta, preparação e gravação                           | `packages/db/src/importar-prime-*.ts`                                                             |
| CLI                                                    | `packages/db/src/importar-prime.cli.ts` (`pnpm --filter @frota/db importar:prime`)                |
| Migrações                                              | `packages/db/drizzle/0004_dados_prime.sql` a `0007_veiculos_chaves_backfill.sql`                  |
| Seed no formato do real                                | `packages/db/src/seed-prime.ts`                                                                   |
| API                                                    | `apps/api/src/postos/`, campos novos em `veiculos` e `abastecimentos`                             |
| Telas                                                  | ficha do veículo (aba Abastecimentos e card Cadastro no Prime), lista de veículos, `/precos-rede` |
