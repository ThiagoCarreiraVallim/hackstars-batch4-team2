// Schema do Postgres (Drizzle, colunas em snake_case via `casing`). Espelha @frota/domain;
// schema.test.ts garante que os enums não divergem. Não importe outros pacotes aqui:
// o drizzle-kit carrega este arquivo isolado.
import {
  bigint,
  boolean,
  char,
  check,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  time,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

// --- enums (mesma ordem de packages/domain/src/schemas.ts) -------------------------------

export const contratoTipo = pgEnum('contrato_tipo', [
  'proprio',
  'localiza',
  'transamerica',
  'locacao_americas',
]);
export const veiculoSituacao = pgEnum('veiculo_situacao', [
  'ativo',
  'manutencao',
  'bloqueado',
  'inativo',
  'sinistrado',
]);
export const empresaCodigo = pgEnum('empresa_codigo', ['amazonia', 'araguaia', 'tratormaq']);
export const veiculoUso = pgEnum('veiculo_uso', ['individual', 'coletivo']);
export const veiculoTipo = pgEnum('veiculo_tipo', ['carro', 'caminhonete', 'caminhao', 'moto']);
export const chamadoStatus = pgEnum('chamado_status', [
  'aberto',
  'em_andamento',
  'aguardando',
  'resolvido',
  'cancelado',
]);
export const prioridade = pgEnum('prioridade', ['baixa', 'media', 'alta', 'critica']);
export const evidenciaTipo = pgEnum('evidencia_tipo', ['foto', 'video', 'documento']);
export const manutencaoTipo = pgEnum('manutencao_tipo', [
  'preventiva',
  'corretiva',
  'revisao',
  'pneus',
  'sinistro',
]);
export const multaStatus = pgEnum('multa_status', [
  'recebida',
  'condutor_identificado',
  'em_recurso',
  'paga',
  'cancelada',
]);
export const documentoTipo = pgEnum('documento_tipo', [
  'crlv',
  'ipva',
  'licenciamento',
  'seguro',
  'fatura',
  'nota_fiscal',
  'outro',
  'cnh',
]);
/**
 * Níveis de acesso (#127): os 4 primeiros valem; `financeiro`, `prestador` e `admin_ti` ficam
 * no enum sem uso (a migração 0026 levou quem os tinha para o nível novo).
 */
export const papel = pgEnum('papel', [
  'condutor',
  'gestor_filial',
  'gestao_frota',
  'diretoria',
  'financeiro',
  'prestador',
  'admin_ti',
]);
/** Só os 4 níveis entram e saem das colunas `papel` (os legados não são mais gravados). */
export type PapelAtivo = 'condutor' | 'gestor_filial' | 'gestao_frota' | 'diretoria';
export const origem = pgEnum('origem', [
  'whatsapp',
  'formulario',
  'web',
  'pwa',
  'prime',
  'importacao',
  'sistema',
]);
export const combustivel = pgEnum('combustivel', ['gasolina', 'etanol', 'diesel', 'flex']);
export const cartaoStatus = pgEnum('cartao_status', ['liberado', 'bloqueado']);
export const abastecimentoStatus = pgEnum('abastecimento_status', ['aprovado', 'recusado']);
export const atendimentoSituacao = pgEnum('atendimento_situacao', [
  'aberto',
  'em_andamento',
  'encaminhado',
  'resolvido',
]);
export const nivelCombustivel = pgEnum('nivel_combustivel', ['R', '1/4', '1/2', '3/4', 'C']);
export const utilizacaoTipo = pgEnum('utilizacao_tipo', ['saida', 'retorno']);
export const kmFonte = pgEnum('km_fonte', [
  'texto',
  'foto',
  'checklist',
  'abastecimento',
  'rastreador',
  'manual',
]);
export const checklistCategoria = pgEnum('checklist_categoria', ['obrigatorio', 'situacional']);
export const checklistItemTipo = pgEnum('checklist_item_tipo', [
  'ok_nok',
  'sim_nao',
  'texto',
  'numero',
  'nivel',
  'foto',
  'assinatura',
]);
export const validacaoIaSituacao = pgEnum('validacao_ia_situacao', [
  'pendente',
  'aprovada',
  'alerta',
  'recusada',
]);
export const revisaoSituacao = pgEnum('revisao_situacao', ['pendente', 'aprovado', 'recusado']);
export const checklistPrazoSituacao = pgEnum('checklist_prazo_situacao', [
  'no_prazo',
  'em_aprovacao',
  'aprovado_automatico',
  'aprovado_gestor',
  'recusado',
]);
export const subunidadeTipo = pgEnum('subunidade_tipo', [
  'regional',
  'filial',
  'departamento',
  'centro_custo',
  'outro',
]);
export const ordemServicoTipo = pgEnum('ordem_servico_tipo', [
  'manutencao',
  'servico_cliente',
  'vistoria',
  'outro',
]);
export const ordemServicoSituacao = pgEnum('ordem_servico_situacao', [
  'aberta',
  'em_execucao',
  'aguardando_peca',
  'concluida',
  'cancelada',
]);
export const regraEscopo = pgEnum('regra_escopo', ['geral', 'filial', 'veiculo']);
export const importacaoFonte = pgEnum('importacao_fonte', [
  'prime',
  'mobi7',
  'sigasul',
  'localiza',
  'transamerica',
  'multas',
  'outro',
  'planilha_frota',
  'planilha_orcamento',
  'planilha_pessoas',
  'planilha_unidades',
]);
export const importacaoSituacao = pgEnum('importacao_situacao', [
  'recebida',
  'validada',
  'importada',
  'falhou',
]);
export const fechamentoSituacao = pgEnum('fechamento_situacao', [
  'coletando',
  'em_revisao',
  'pronto',
  'assinado',
  'enviado',
]);
export const cartaoAcao = pgEnum('cartao_acao', ['bloquear', 'liberar']);
export const orcamentoCategoria = pgEnum('orcamento_categoria', [
  'combustivel_gasolina',
  'combustivel_etanol',
  'combustivel_diesel',
  'oleo_lubrificantes',
  'arla',
  'locacao_automovel',
  'locacao_caminhao',
  'locacao_manutencao_multa',
  'rastreador',
  'manutencao_frota',
]);
export const orcamentoOrigem = pgEnum('orcamento_origem', [
  'cartao_prime',
  'financeiro_local',
  'locadora',
]);
export const origemDado = pgEnum('origem_dado', ['sistema', 'simulado', 'prime_anonimizado']);
export const vinculoPrime = pgEnum('vinculo_prime', ['proprio', 'locado', 'emprestado']);
export const produtoPosto = pgEnum('produto_posto', ['gasolina', 'etanol', 'diesel', 'diesel_s10']);
export const origemPreco = pgEnum('origem_preco', ['rpa', 'manual']);
export const seloPosto = pgEnum('selo_posto', ['melhor_escolha', 'boa']);
export const emprestimoSituacao = pgEnum('emprestimo_situacao', [
  'solicitado',
  'recusado',
  'saida_pendente',
  'emprestado',
  'devolucao_pendente',
  'devolvido',
  'cancelado',
]);
/** #104: resumos agendados do agente de WhatsApp (espelha TIPOS_RESUMO). */
export const resumoTipo = pgEnum('resumo_tipo', [
  'semanal_filial',
  'mensal_diretoria',
  'diario_bloqueios',
]);
/** #107: formato do widget de dashboard (espelha KINDS_WIDGET: artefatos menos `file`). */
export const dashboardWidgetKind = pgEnum('dashboard_widget_kind', [
  'metric',
  'bars',
  'series',
  'report',
  'comparison',
  'list',
  'timeline',
]);

// --- colunas comuns ---------------------------------------------------------------------

const timestamps = {
  criadoEm: timestamp({ withTimezone: true }).notNull().defaultNow(),
  atualizadoEm: timestamp({ withTimezone: true }).notNull().defaultNow(),
};
/** true = dado gerado pelo seed (simulado), nunca dado real. */
const simulado = boolean().notNull().default(false);
/**
 * De onde veio a linha (detalha o `simulado`): 'sistema' (cadastro na tela/API/agente),
 * 'simulado' (seed) ou 'prime_anonimizado' (importar:prime). O nome do valor ficou da 1ª versão:
 * o dado é PSEUDONIMIZADO (HMAC com chave), não anonimizado, e continua sendo dado pessoal
 * para a LGPD (docs/DADOS-REAIS.md §4).
 */
const origemDoDado = () => origemDado().notNull().default('sistema');
/** Litros, km/l e valores: numeric no banco, number no TypeScript. */
const litros = () => numeric({ precision: 10, scale: 2, mode: 'number' });
const dinheiro = () => numeric({ precision: 12, scale: 2, mode: 'number' });
/**
 * Revisão humana (R10/F15): o que a IA ou o condutor mandam entra `pendente` e só vira
 * oficial quando uma pessoa aprova. `revisadoPor` = id em `usuarios` (ou `sub` do Logto).
 */
const revisao = () => ({
  revisao: revisaoSituacao().notNull().default('pendente'),
  revisadoPor: text(),
  revisadoEm: timestamp({ withTimezone: true }),
  revisaoObservacao: text(),
});
/**
 * Registro gravado pelo agente do WhatsApp: `idMensagem` é a chave de idempotência
 * (header `Idempotency-Key`); repetir a chave devolve o mesmo registro.
 */
const doAgente = () => ({
  origem: origem().notNull().default('web'),
  idMensagem: text().unique(),
  atendimentoId: uuid().references((): AnyPgColumn => atendimentos.id),
});

// --- estrutura: empresas, filiais, departamentos, subunidades ---------------------------

/** Empresas do grupo (Amazônia Máquinas, Araguaia, Tratormáq). */
export const empresas = pgTable('empresas', {
  id: uuid().primaryKey().defaultRandom(),
  codigo: empresaCodigo().notNull().unique(),
  nome: text().notNull(),
  /** Código do cliente no Prime (o mesmo do login do RPA). Chave da importação. */
  codigoPrime: integer().unique(),
  simulado,
  ...timestamps,
});

/**
 * Filial = cidade de uma empresa do grupo. O departamento fica separado (departamentos).
 * Vinda do Prime, a filial é a `unidade` (texto do Prime em `unidadePrime`); o Prime não diz
 * a cidade, que fica "Não informada" até uma pessoa ajustar.
 */
export const filiais = pgTable(
  'filiais',
  {
    id: uuid().primaryKey().defaultRandom(),
    empresaId: uuid().references(() => empresas.id),
    nome: text().notNull(),
    cidade: text().notNull(),
    uf: char({ length: 2 }).notNull().default('MT'),
    /** Nome da unidade no Prime (ex.: "SNP01 - SERVICOS"), espaços normalizados. */
    unidadePrime: text(),
    origemDado: origemDoDado(),
    simulado,
    ...timestamps,
  },
  (t) => [uniqueIndex('filiais_empresa_unidade_prime_uq').on(t.empresaId, t.unidadePrime)],
);

/**
 * Departamento (setor) dentro da filial, editável pelo gestor de frota (C4). `codigo` é um
 * slug estável (`^[a-z0-9_]{1,50}$`; os de DEPARTAMENTOS vêm da planilha e do Prime) e
 * renomear muda só o `nome`. Descontinuado (`ativo = false`) sai das listas e dos novos
 * cadastros, mas continua nos registros antigos e no escopo dos gestores.
 */
export const departamentos = pgTable(
  'departamentos',
  {
    id: uuid().primaryKey().defaultRandom(),
    codigo: text().notNull().unique(),
    nome: text().notNull(),
    ativo: boolean().notNull().default(true),
    simulado,
    ...timestamps,
  },
  (t) => [uniqueIndex('departamentos_nome_uq').on(sql`lower(${t.nome})`)],
);

/**
 * Entidades de agrupamento para filtros e orçamento: regional, centro de custo / área
 * (ADM, Corporativo, Negócios Digitais, Máquinas, Peças, Serviços...). Árvore por `paiId`.
 * A `subunidade` do Prime entra como centro_custo com código `prime:<empresa>:<nome>`.
 */
export const subunidades = pgTable(
  'subunidades',
  {
    id: uuid().primaryKey().defaultRandom(),
    tipo: subunidadeTipo().notNull(),
    codigo: text().notNull(),
    nome: text().notNull(),
    paiId: uuid().references((): AnyPgColumn => subunidades.id),
    filialId: uuid().references(() => filiais.id),
    ativo: boolean().notNull().default(true),
    origemDado: origemDoDado(),
    simulado,
    ...timestamps,
  },
  (t) => [unique('subunidades_tipo_codigo_uq').on(t.tipo, t.codigo)],
);

// --- pessoas ----------------------------------------------------------------------------

/**
 * Cadastro único da pessoa (condutor, gestor...). É a chave do vínculo veículo × pessoa e do
 * reconhecimento pelo WhatsApp (`telefone`). O login fica em `usuarios`.
 */
export const condutores = pgTable(
  'condutores',
  {
    id: uuid().primaryKey().defaultRandom(),
    nome: text().notNull(),
    /** LGPD: só dígitos; exibir mascarado (mascararCpf). Null = sem CPF no Prime. */
    cpf: char({ length: 11 }).unique(),
    /** LGPD: só dígitos; exibir mascarado (mascararCnh). Null = cadastro só com a validade. */
    cnh: char({ length: 11 }),
    /** Null = sem validade informada. */
    cnhValidade: date({ mode: 'date' }),
    /** Categoria da CNH como o Prime traz (A, B, AB, D, AE...). */
    cnhCategoria: text(),
    filialId: uuid()
      .notNull()
      .references(() => filiais.id),
    /** Subunidade do Prime (centro de custo) da pessoa. */
    subunidadeId: uuid().references(() => subunidades.id),
    /** Setor da pessoa (C4: "Pessoas" do departamento e escopo do gestor). Null = sem setor. */
    departamentoId: uuid().references(() => departamentos.id),
    /** Empresa onde a pessoa foi importada do Prime (com `codigoPrime` = reg_condutor). */
    empresaId: uuid().references(() => empresas.id),
    codigoPrime: integer(),
    /**
     * Importação do Prime: HMAC do CPF (ou empresa + registro) original. Identifica a pessoa
     * entre empresas e execuções sem guardar o dado real. Pseudônimo: sem a chave não se volta
     * ao original; com a chave, um CPF dá para achar por força bruta.
     */
    chaveAnonima: text().unique(),
    cargo: text(),
    /**
     * @deprecated espelho do telefone principal (só dígitos com DDI, ex.: 5566999990001).
     * Fonte da verdade: telefones_pessoa (um trigger sincroniza o principal).
     */
    telefone: text().unique(),
    email: text(),
    papel: papel().$type<PapelAtivo>().notNull().default('condutor'),
    /** F17: o gestor liga a exigência de documentação por cadastro. */
    exigirDocumentacao: boolean().notNull().default(false),
    /** Cota pessoal de combustível em litros por mês (Cuiabá). Null = sem cota pessoal. */
    cotaLitrosMes: litros(),
    cadastroBloqueado: boolean().notNull().default(false),
    motivoBloqueio: text(),
    ativo: boolean().notNull().default(true),
    origemDado: origemDoDado(),
    simulado,
    ...timestamps,
  },
  (t) => [
    index('condutores_filial_idx').on(t.filialId),
    index('condutores_departamento_idx').on(t.departamentoId),
    uniqueIndex('condutores_empresa_codigo_prime_uq').on(t.empresaId, t.codigoPrime),
    check(
      'condutores_cota_litros_mes_ck',
      sql`${t.cotaLitrosMes} IS NULL OR ${t.cotaLitrosMes} > 0`,
    ),
  ],
);

/**
 * Telefones da pessoa (uma pode ter vários): é por eles que ela entra no WhatsApp e no ERP.
 * `telefone` em E.164 (+5566999990001), único no sistema; no máximo um `principal` por pessoa.
 * `condutores.telefone` continua como espelho do principal (compatibilidade): a migração 0003
 * copiou os existentes e um trigger mantém o principal em dia quando a coluna muda.
 */
export const telefonesPessoa = pgTable(
  'telefones_pessoa',
  {
    id: uuid().primaryKey().defaultRandom(),
    condutorId: uuid()
      .notNull()
      .references(() => condutores.id, { onDelete: 'cascade' }),
    telefone: text().notNull().unique(),
    principal: boolean().notNull().default(false),
    /** true = a pessoa confirmou o número (ex.: código por SMS/WhatsApp ou login no Logto). */
    verificado: boolean().notNull().default(false),
    simulado,
    criadoEm: timestamps.criadoEm,
  },
  (t) => [
    index('telefones_pessoa_condutor_idx').on(t.condutorId),
    uniqueIndex('telefones_pessoa_principal_uq')
      .on(t.condutorId)
      .where(sql`${t.principal}`),
    check('telefones_pessoa_e164_ck', sql`${t.telefone} ~ '^\\+[1-9][0-9]{7,14}$'`),
  ],
);

/** Usuários do sistema, sincronizados do Logto (JIT no primeiro acesso ou em lote). */
export const usuarios = pgTable('usuarios', {
  id: uuid().primaryKey().defaultRandom(),
  /** `sub` do Logto. */
  logtoId: text().notNull().unique(),
  email: text(),
  nome: text(),
  telefone: text(),
  papel: papel().$type<PapelAtivo>(),
  /** Papéis como vieram do Logto (pode haver mais de um). */
  papeisLogto: jsonb().$type<string[]>().notNull().default([]),
  condutorId: uuid().references(() => condutores.id),
  filialId: uuid().references(() => filiais.id),
  ativo: boolean().notNull().default(true),
  ultimoAcessoEm: timestamp({ withTimezone: true }),
  sincronizadoEm: timestamp({ withTimezone: true }),
  /** Senha temporária (gerada pelo gestor): a API exige a troca antes de qualquer rota. */
  trocarSenha: boolean().notNull().default(false),
  senhaTrocadaEm: timestamp({ withTimezone: true }),
  /** Espelho do bloqueio do sentinel do Logto (webhook Identifier.Lockout), para /entrar avisar. */
  bloqueadoAte: timestamp({ withTimezone: true }),
  /**
   * LGPD: quando a pessoa respondeu SIM ao termo do agente de WhatsApp (#100). null = sem
   * consentimento (nunca deu ou mandou SAIR); o agente só atende gestores com valor aqui.
   */
  agenteConsentimentoEm: timestamp({ withTimezone: true }),
  ...timestamps,
});

/**
 * Resumos agendados que a pessoa assina para receber pelo WhatsApp (#104). Uma linha por
 * pessoa e tipo; o tick da API manda ao agente quem tem `ativo`, consentimento
 * (`usuarios.agente_consentimento_em`) e telefone. `horario` é HH:MM em Cuiabá; `dia` é o dia
 * da semana ISO (1 = segunda) no semanal, o dia do mês (1 a 28) no mensal e null no diário.
 * `ultimoEnvioEm` é a trava de idempotência: o tick só reserva o envio com um UPDATE
 * condicional (`ultimo_envio_em` anterior ao agendamento). Sem seed: cada pessoa assina.
 */
export const agenteAssinaturas = pgTable(
  'agente_assinaturas',
  {
    id: uuid().primaryKey().defaultRandom(),
    usuarioId: uuid()
      .notNull()
      .references(() => usuarios.id, { onDelete: 'cascade' }),
    tipo: resumoTipo().notNull(),
    ativo: boolean().notNull().default(true),
    horario: text().notNull(),
    dia: integer(),
    ultimoEnvioEm: timestamp({ withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    uniqueIndex('agente_assinaturas_usuario_tipo_uq').on(t.usuarioId, t.tipo),
    index('agente_assinaturas_ativas_idx')
      .on(t.tipo)
      .where(sql`${t.ativo}`),
    check('agente_assinaturas_horario_ck', sql`${t.horario} ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'`),
    check(
      'agente_assinaturas_dia_ck',
      sql`(${t.tipo} = 'diario_bloqueios' and ${t.dia} is null)
        or (${t.tipo} = 'semanal_filial' and ${t.dia} between 1 and 7)
        or (${t.tipo} = 'mensal_diretoria' and ${t.dia} between 1 and 28)`,
    ),
  ],
);

/**
 * Visões personalizadas salvas por pessoa (F11). `config` segue `configVisaoSchema` de
 * @frota/domain (validada na API antes de gravar). Sem seed: cada pessoa monta as suas.
 */
export const visoesSalvas = pgTable(
  'visoes_salvas',
  {
    id: uuid().primaryKey().defaultRandom(),
    usuarioId: uuid()
      .notNull()
      .references(() => usuarios.id, { onDelete: 'cascade' }),
    nome: text().notNull(),
    config: jsonb().$type<Record<string, unknown>>().notNull(),
    ...timestamps,
  },
  (t) => [
    uniqueIndex('visoes_salvas_usuario_nome_uq').on(t.usuarioId, sql`lower(${t.nome})`),
    index('visoes_salvas_usuario_idx').on(t.usuarioId),
    check('visoes_salvas_nome_ck', sql`char_length(${t.nome}) between 1 and 60`),
  ],
);

/**
 * Dashboards salvos (#107). O dono edita; `compartilhado_com` (papéis) só vê, e cada um vê o
 * próprio escopo: os widgets guardam a consulta, que roda de novo com a sessão de quem abre.
 * `layout` = configuração da grade (`layoutDashboardSchema`); as posições ficam nos widgets.
 */
export const dashboards = pgTable(
  'dashboards',
  {
    id: uuid().primaryKey().defaultRandom(),
    usuarioId: uuid()
      .notNull()
      .references(() => usuarios.id, { onDelete: 'cascade' }),
    nome: text().notNull(),
    compartilhadoCom: papel()
      .array()
      .notNull()
      .default(sql`'{}'::papel[]`),
    layout: jsonb().$type<Record<string, unknown>>().notNull(),
    ...timestamps,
  },
  (t) => [
    uniqueIndex('dashboards_usuario_nome_uq').on(t.usuarioId, sql`lower(${t.nome})`),
    index('dashboards_usuario_idx').on(t.usuarioId, t.atualizadoEm),
    index('dashboards_compartilhado_idx').using('gin', t.compartilhadoCom),
    check('dashboards_nome_ck', sql`char_length(${t.nome}) between 1 and 60`),
  ],
);

/** Widget = consulta do /mcp (ferramenta + argumentos), nunca o resultado. Grade de 12 colunas. */
/** Tipos de gráfico de um widget (#134). Espelha `VISUAIS_GRAFICO` (teste de paridade). */
export const VISUAIS_WIDGET = [
  'barras',
  'barras_horizontais',
  'barras_empilhadas',
  'linha',
  'area',
  'area_empilhada',
  'pizza',
  'donut',
  'radar',
  'radial',
] as const;

export const dashboardWidgets = pgTable(
  'dashboard_widgets',
  {
    id: uuid().primaryKey().defaultRandom(),
    dashboardId: uuid()
      .notNull()
      .references(() => dashboards.id, { onDelete: 'cascade' }),
    ferramenta: text().notNull(),
    argumentos: jsonb().$type<Record<string, unknown>>().notNull(),
    kind: dashboardWidgetKind().notNull(),
    titulo: text().notNull(),
    /**
     * Tipo de gráfico do widget (#134, `VISUAIS_GRAFICO` do domain); null = o padrão do cartão.
     * Texto com CHECK (e não enum) para acrescentar tipo sem `ALTER TYPE`.
     */
    visual: text(),
    x: integer().notNull(),
    y: integer().notNull(),
    w: integer().notNull(),
    h: integer().notNull(),
    ...timestamps,
  },
  (t) => [
    index('dashboard_widgets_dashboard_idx').on(t.dashboardId),
    check('dashboard_widgets_titulo_ck', sql`char_length(${t.titulo}) between 1 and 80`),
    check(
      'dashboard_widgets_visual_ck',
      sql`${t.visual} is null or ${t.visual} in (${sql.raw(VISUAIS_WIDGET.map((v) => `'${v}'`).join(', '))})`,
    ),
    check(
      'dashboard_widgets_posicao_ck',
      sql`${t.x} >= 0 and ${t.y} >= 0 and ${t.w} between 1 and 12 and ${t.h} between 1 and 24 and ${t.x} + ${t.w} <= 12`,
    ),
  ],
);

/**
 * Conversas do assistente no chat web (#105). Só a lista: as falas ficam no checkpointer do
 * agente (thread `analitico:web:<usuario_id>:<id>`). Título = primeira pergunta cortada
 * (`tituloDaConversa` do domain).
 */
export const assistenteConversas = pgTable(
  'assistente_conversas',
  {
    id: uuid().primaryKey().defaultRandom(),
    usuarioId: uuid()
      .notNull()
      .references(() => usuarios.id, { onDelete: 'cascade' }),
    titulo: text().notNull(),
    ...timestamps,
  },
  (t) => [
    index('assistente_conversas_usuario_idx').on(t.usuarioId, t.atualizadoEm),
    check('assistente_conversas_titulo_ck', sql`char_length(${t.titulo}) between 1 and 60`),
  ],
);

/**
 * Setores que o gestor de filial acompanha (C4). Sem linha = vê a filial inteira. O usuário
 * nasce no primeiro login (JIT), então o seed não grava aqui.
 */
export const usuarioDepartamentos = pgTable(
  'usuario_departamentos',
  {
    usuarioId: uuid()
      .notNull()
      .references(() => usuarios.id, { onDelete: 'cascade' }),
    departamentoId: uuid()
      .notNull()
      .references(() => departamentos.id),
    criadoEm: timestamps.criadoEm,
    /** `sub` do Logto de quem definiu (ou `servico`). */
    criadoPor: text(),
  },
  (t) => [
    primaryKey({ columns: [t.usuarioId, t.departamentoId] }),
    index('usuario_departamentos_departamento_idx').on(t.departamentoId),
  ],
);

// --- veículos ---------------------------------------------------------------------------

/** Capacidade do tanque por modelo (regra 2 do Prime), editável pelo gestor de frota. */
export const tanquesModelo = pgTable(
  'tanques_modelo',
  {
    id: uuid().primaryKey().defaultRandom(),
    marca: text().notNull(),
    modelo: text().notNull(),
    capacidadeL: litros().notNull(),
    simulado,
    ...timestamps,
  },
  (t) => [unique('tanques_modelo_marca_modelo_uq').on(t.marca, t.modelo)],
);

export const veiculos = pgTable(
  'veiculos',
  {
    id: uuid().primaryKey().defaultRandom(),
    placa: text().notNull().unique(),
    marca: text().notNull(),
    modelo: text().notNull(),
    /** Ano do modelo; null = o Prime não informa ("INDISPONIVEL"). */
    ano: integer(),
    empresaId: uuid().references(() => empresas.id),
    filialId: uuid()
      .notNull()
      .references(() => filiais.id),
    /** Null = sem departamento fixo. */
    departamentoId: uuid().references(() => departamentos.id),
    centroCustoId: uuid().references(() => subunidades.id),
    /** Null = sem condutor fixo (uso coletivo). */
    condutorId: uuid().references(() => condutores.id),
    uso: veiculoUso().notNull().default('individual'),
    tipo: veiculoTipo(),
    situacao: veiculoSituacao().notNull().default('ativo'),
    kmAtual: integer().notNull().default(0),
    combustivel: combustivel(),
    /** Sobrepõe `tanques_modelo` quando preenchido. */
    capacidadeTanqueL: litros(),
    renavam: text(),
    chassi: text(),
    /** Cartão Prime: só os 4 últimos dígitos. */
    cartaoFinal: char({ length: 4 }),
    cartaoStatus: cartaoStatus().notNull().default('liberado'),
    cartaoMotivo: text(),
    cartaoAtualizadoEm: timestamp({ withTimezone: true }),
    /** F17: o gestor liga a exigência de documentação por cadastro. */
    exigirDocumentacao: boolean().notNull().default(false),
    /** Cota de combustível do veículo em litros por mês. Null = sem cota própria. */
    cotaLitrosMes: litros(),
    /**
     * CRLV liberado para o condutor vinculado ver e baixar (#44, #49). Fonte única da liberação;
     * volta a false quando a gestão envia um arquivo novo. O arquivo e a validade ficam no
     * documento `crlv` mais recente em `documentos`.
     */
    crlvDisponivel: boolean().notNull().default(false),
    // --- Prime (export de veículos) ---
    /** `cod_veiculo` do Prime; único por empresa. */
    codigoPrime: integer(),
    /**
     * Importação do Prime: HMAC da placa original no formato Mercosul (a placa gravada é
     * fictícia). As outras chaves do mesmo veículo ficam em `veiculos_chaves`.
     */
    chaveAnonima: text().unique(),
    /** Prefixo/apelido da frota no Prime (`prefixo_veiculo`). */
    prefixo: text(),
    /** `vloc_veiculo`: próprio, locado ou emprestado (o Prime não diz qual locadora). */
    vinculoPrime: vinculoPrime(),
    /** `tipo_veiculo` como veio (LEVE, PASSEIO, UTILITARIO, PESADO, MOTO). */
    tipoPrime: text(),
    /** Saldo do cartão no ciclo (R$): contratado e restante. */
    saldoContratado: dinheiro(),
    saldoRestante: dinheiro(),
    /** Campos de controle do Prime sem uso direto ainda (sem dado pessoal). */
    dadosPrime: jsonb().$type<Record<string, string | number | boolean | null>>(),
    /** Quando a linha foi atualizada pela última importação do Prime. */
    primeAtualizadoEm: timestamp({ withTimezone: true }),
    origemDado: origemDoDado(),
    simulado,
    ...timestamps,
  },
  (t) => [
    index('veiculos_filial_idx').on(t.filialId),
    index('veiculos_condutor_idx').on(t.condutorId),
    uniqueIndex('veiculos_empresa_codigo_prime_uq').on(t.empresaId, t.codigoPrime),
    check('veiculos_cota_litros_mes_ck', sql`${t.cotaLitrosMes} IS NULL OR ${t.cotaLitrosMes} > 0`),
  ],
);

/**
 * F01: condutores vinculados ao veículo (vários por veículo; o checklist é do veículo e
 * qualquer vinculado pode enviar). No máximo um `principal`; `veiculos.condutor_id` é o
 * espelho dele (agente e painel leem a coluna) e o service mantém os dois na mesma transação.
 */
export const veiculoCondutores = pgTable(
  'veiculo_condutores',
  {
    id: uuid().primaryKey().defaultRandom(),
    veiculoId: uuid()
      .notNull()
      .references(() => veiculos.id),
    condutorId: uuid()
      .notNull()
      .references(() => condutores.id),
    principal: boolean().notNull().default(false),
    vinculadoEm: timestamp({ withTimezone: true }).notNull().defaultNow(),
    /** `sub` do Logto de quem vinculou, `migracao` ou `seed`. */
    vinculadoPor: text().notNull(),
    simulado,
  },
  (t) => [
    unique('veiculo_condutores_veiculo_condutor_uq').on(t.veiculoId, t.condutorId),
    uniqueIndex('veiculo_condutores_principal_uq')
      .on(t.veiculoId)
      .where(sql`${t.principal}`),
    index('veiculo_condutores_condutor_idx').on(t.condutorId),
  ],
);

/**
 * F01: intervalo de revisão por modelo, editável pelo gestor de frota. Sem linha = 10.000 km
 * (INTERVALO_REVISAO_PADRAO_KM de @frota/domain).
 */
export const intervalosRevisao = pgTable(
  'intervalos_revisao',
  {
    id: uuid().primaryKey().defaultRandom(),
    marca: text().notNull(),
    modelo: text().notNull(),
    intervaloKm: integer().notNull(),
    atualizadoPor: text(),
    ...timestamps,
  },
  (t) => [
    unique('intervalos_revisao_marca_modelo_uq').on(t.marca, t.modelo),
    check('intervalos_revisao_intervalo_km_ck', sql`${t.intervaloKm} BETWEEN 1000 AND 100000`),
  ],
);

/**
 * Importação do Prime: todas as chaves HMAC que já identificaram o veículo (placa no formato
 * Mercosul, placa como veio, chassi, RENAVAM). Troca de placa (AAA9999 → AAA9A99 ou placa
 * nova) não perde o histórico: as transações antigas acham o veículo pela chave antiga. A
 * chave principal continua em `veiculos.chave_anonima`. Sem dado real: só HMAC.
 */
export const veiculosChaves = pgTable(
  'veiculos_chaves',
  {
    chave: text().primaryKey(),
    veiculoId: uuid()
      .notNull()
      .references(() => veiculos.id, { onDelete: 'cascade' }),
    /** placa, chassi ou renavam. */
    tipo: text().notNull(),
    criadoEm: timestamps.criadoEm,
  },
  (t) => [index('veiculos_chaves_veiculo_idx').on(t.veiculoId)],
);

export const contratos = pgTable(
  'contratos',
  {
    id: uuid().primaryKey().defaultRandom(),
    veiculoId: uuid()
      .notNull()
      .references(() => veiculos.id),
    tipo: contratoTipo().notNull(),
    inicio: date({ mode: 'date' }).notNull(),
    fim: date({ mode: 'date' }),
    valorMensal: numeric({ precision: 12, scale: 2 }),
    franquiaKmMensal: integer(),
    franquiaPneus: integer(),
    simulado,
    ...timestamps,
  },
  (t) => [index('contratos_veiculo_idx').on(t.veiculoId)],
);

/** Períodos de posse (quem estava com o veículo): base para atribuir dano e multa. */
export const possesVeiculo = pgTable(
  'posses_veiculo',
  {
    id: uuid().primaryKey().defaultRandom(),
    veiculoId: uuid()
      .notNull()
      .references(() => veiculos.id),
    condutorId: uuid()
      .notNull()
      .references(() => condutores.id),
    inicio: timestamp({ withTimezone: true }).notNull(),
    fim: timestamp({ withTimezone: true }),
    kmInicio: integer(),
    kmFim: integer(),
    /** Termo de passagem: chave no storage + SHA-256 (R5). */
    termoChave: text(),
    termoSha256: char({ length: 64 }),
    simulado,
    ...timestamps,
  },
  (t) => [index('posses_veiculo_veiculo_inicio_idx').on(t.veiculoId, t.inicio)],
);

// --- empréstimo entre departamentos (F01, #45) ------------------------------------------

/**
 * Empréstimo de veículo entre departamentos: o gestor do setor destino pede, o Gestor de Frota
 * autoriza, o setor dono (origem) faz o checklist de saída e o destino, o de devolução. Os
 * checklists são checklists normais do veículo (contam como o semanal, C2). Um ativo por
 * veículo (índice parcial). `numero` vira o código exibido (EMP-0001).
 */
export const emprestimos = pgTable(
  'emprestimos',
  {
    id: uuid().primaryKey().defaultRandom(),
    numero: integer().notNull().unique().generatedAlwaysAsIdentity(),
    veiculoId: uuid()
      .notNull()
      .references(() => veiculos.id),
    /** Filial do veículo (setor dono = esta filial + departamento de origem). */
    filialId: uuid()
      .notNull()
      .references(() => filiais.id),
    departamentoOrigemId: uuid()
      .notNull()
      .references(() => departamentos.id),
    /** Filial do gestor que pediu (setor destino = esta filial + departamento de destino). */
    filialDestinoId: uuid()
      .notNull()
      .references(() => filiais.id),
    departamentoDestinoId: uuid()
      .notNull()
      .references(() => departamentos.id),
    /** Null = seed ou sessão de desenvolvimento. */
    solicitadoPor: uuid().references(() => usuarios.id),
    /** Quem vai usar o veículo (pessoa da equipe do destino). */
    condutorId: uuid()
      .notNull()
      .references(() => condutores.id),
    dias: integer().notNull(),
    motivo: text().notNull(),
    situacao: emprestimoSituacao().notNull().default('solicitado'),
    /** `sub` do Logto de quem autorizou ou recusou. */
    autorizadoPor: text(),
    autorizadoEm: timestamp({ withTimezone: true }),
    motivoRecusa: text(),
    saidaExecutorId: uuid().references(() => condutores.id),
    saidaDesignadoPor: text(),
    saidaChecklistId: uuid().references(() => checklists.id),
    saidaKm: integer(),
    saidaNivelCombustivel: nivelCombustivel(),
    /** Rótulos das perguntas com resposta de problema no checklist de saída. */
    saidaProblemas: jsonb().$type<string[]>().notNull().default([]),
    saidaEm: timestamp({ withTimezone: true }),
    devolucaoPrevistaEm: timestamp({ withTimezone: true }),
    devolucaoExecutorId: uuid().references(() => condutores.id),
    devolucaoDesignadoPor: text(),
    devolucaoChecklistId: uuid().references(() => checklists.id),
    devolucaoKm: integer(),
    devolucaoNivelCombustivel: nivelCombustivel(),
    devolucaoProblemas: jsonb().$type<string[]>().notNull().default([]),
    devolvidoEm: timestamp({ withTimezone: true }),
    kmRodados: integer(),
    /** Problemas da devolução que não estavam na saída. */
    problemasNovos: jsonb().$type<string[]>().notNull().default([]),
    /** Posse aberta na saída para quem vai usar (multa e dano caem nela); fechada na devolução. */
    posseId: uuid().references(() => possesVeiculo.id),
    simulado,
    ...timestamps,
  },
  (t) => [
    uniqueIndex('emprestimos_veiculo_ativo_uq')
      .on(t.veiculoId)
      .where(
        sql`${t.situacao} IN ('solicitado', 'saida_pendente', 'emprestado', 'devolucao_pendente')`,
      ),
    index('emprestimos_situacao_idx').on(t.situacao),
    index('emprestimos_origem_idx').on(t.filialId, t.departamentoOrigemId),
    index('emprestimos_destino_idx').on(t.filialDestinoId, t.departamentoDestinoId),
    check('emprestimos_dias_ck', sql`${t.dias} BETWEEN 1 AND 365`),
  ],
);

/** Linha do tempo do empréstimo (sem CPF/CNH nem telefone). */
export const emprestimosHistorico = pgTable(
  'emprestimos_historico',
  {
    id: uuid().primaryKey().defaultRandom(),
    emprestimoId: uuid()
      .notNull()
      .references(() => emprestimos.id, { onDelete: 'cascade' }),
    ocorridoEm: timestamp({ withTimezone: true }).notNull().defaultNow(),
    /** `sub` do Logto, `servico` ou `seed`. */
    atorId: text().notNull(),
    situacao: emprestimoSituacao().notNull(),
    texto: text().notNull(),
    simulado,
  },
  (t) => [index('emprestimos_historico_emprestimo_idx').on(t.emprestimoId, t.ocorridoEm)],
);

// --- atendimento (WhatsApp) e chamados --------------------------------------------------

/** OS do atendimento: aberta em silêncio na 1ª mensagem da conversa (F08). */
export const atendimentos = pgTable(
  'atendimentos',
  {
    id: uuid().primaryKey().defaultRandom(),
    /** OS-AAAAMMDD-NNNN (gerarCodigoOs de @frota/domain). */
    codigo: text().notNull().unique(),
    pessoaId: uuid()
      .notNull()
      .references(() => condutores.id),
    veiculoId: uuid().references(() => veiculos.id),
    canal: origem().notNull().default('whatsapp'),
    situacao: atendimentoSituacao().notNull().default('aberto'),
    assunto: text(),
    categoria: text(),
    prioridade: prioridade().notNull().default('media'),
    resumo: text(),
    responsavel: text(),
    idMensagem: text().unique(),
    abertoEm: timestamp({ withTimezone: true }).notNull().defaultNow(),
    encerradoEm: timestamp({ withTimezone: true }),
    simulado,
    ...timestamps,
  },
  (t) => [index('atendimentos_pessoa_idx').on(t.pessoaId, t.abertoEm)],
);

/**
 * Categorias de chamado do C5, com prazo e prioridade fixos. É configuração (não é dado
 * simulado): a migração insere as 11 linhas.
 */
export const categoriasChamado = pgTable('categorias_chamado', {
  id: uuid().primaryKey().defaultRandom(),
  nome: text().notNull().unique(),
  prazoDias: integer().notNull(),
  prioridade: prioridade().notNull(),
  /** Abertura pelo app/web exige ao menos uma evidência (no WhatsApp, sempre foto). */
  evidenciaObrigatoria: boolean().notNull().default(false),
  ordem: integer().notNull().default(0),
  ativo: boolean().notNull().default(true),
});

export const chamados = pgTable(
  'chamados',
  {
    id: uuid().primaryKey().defaultRandom(),
    /** OS-AAAAMMDD-NNNN no dia de Cuiabá; a sequência do dia é a mesma das OS. */
    protocolo: text().notNull().unique(),
    veiculoId: uuid().references(() => veiculos.id),
    /** Id do cadastro (condutores.id) ou nome de quem abriu. */
    abertoPor: text().notNull(),
    /** 'whatsapp' | 'formulario' | 'web' (validado com zod). */
    canal: text().notNull(),
    /** Texto como chegou (agente, app ou web); a categoria do C5 fica em `categoriaId`. */
    categoria: text().notNull(),
    categoriaId: uuid().references(() => categoriasChamado.id),
    prioridade: prioridade().notNull().default('media'),
    status: chamadoStatus().notNull().default('aberto'),
    slaHoras: integer().notNull().default(24),
    responsavel: text(),
    descricao: text().notNull(),
    abertoEm: timestamp({ withTimezone: true }).notNull().defaultNow(),
    /** `abertoEm` + `prazoDias` da categoria. */
    prazoEm: timestamp({ withTimezone: true }),
    emTratamentoEm: timestamp({ withTimezone: true }),
    resolvidoEm: timestamp({ withTimezone: true }),
    idMensagem: text().unique(),
    atendimentoId: uuid().references(() => atendimentos.id),
    /** @deprecated compatibilidade: as evidências ficam em `chamado_evidencias`. */
    fotoChave: text(),
    fotoSha256: char({ length: 64 }),
    simulado,
    ...timestamps,
  },
  (t) => [index('chamados_veiculo_idx').on(t.veiculoId), index('chamados_status_idx').on(t.status)],
);

/** Arquivos do chamado (C5), no storage endereçado pelo SHA-256 (R5). */
export const chamadoEvidencias = pgTable(
  'chamado_evidencias',
  {
    id: uuid().primaryKey().defaultRandom(),
    chamadoId: uuid()
      .notNull()
      .references(() => chamados.id, { onDelete: 'cascade' }),
    tipo: evidenciaTipo().notNull(),
    nome: text().notNull(),
    chave: text().notNull(),
    sha256: char({ length: 64 }).notNull(),
    mimetype: text().notNull(),
    tamanhoBytes: integer().notNull(),
    /** `atorId` de quem enviou (sub do Logto, 'servico' ou condutores.id). */
    enviadoPor: text(),
    criadoEm: timestamps.criadoEm,
  },
  (t) => [index('chamado_evidencias_chamado_idx').on(t.chamadoId)],
);

/** Linha do tempo do chamado (abertura, mudança de etapa e de responsável). Sem telefone. */
export const chamadoHistorico = pgTable(
  'chamado_historico',
  {
    id: uuid().primaryKey().defaultRandom(),
    chamadoId: uuid()
      .notNull()
      .references(() => chamados.id, { onDelete: 'cascade' }),
    em: timestamp({ withTimezone: true }).notNull().defaultNow(),
    atorId: text(),
    atorNome: text(),
    deStatus: chamadoStatus(),
    paraStatus: chamadoStatus(),
    responsavel: text(),
    texto: text().notNull(),
  },
  (t) => [index('chamado_historico_chamado_idx').on(t.chamadoId, t.em)],
);

/** Ordem de serviço cadastrada à mão (manutenção, serviço ao cliente, vistoria). */
export const ordensServico = pgTable(
  'ordens_servico',
  {
    id: uuid().primaryKey().defaultRandom(),
    /** OS-AAAAMMDD-NNNN. */
    codigo: text().notNull().unique(),
    tipo: ordemServicoTipo().notNull(),
    situacao: ordemServicoSituacao().notNull().default('aberta'),
    prioridade: prioridade().notNull().default('media'),
    veiculoId: uuid().references(() => veiculos.id),
    filialId: uuid().references(() => filiais.id),
    chamadoId: uuid().references(() => chamados.id),
    atendimentoId: uuid().references(() => atendimentos.id),
    titulo: text().notNull(),
    descricao: text(),
    prestador: text(),
    responsavel: text(),
    km: integer(),
    /** F06: km faturado ao cliente (OS de serviço). */
    kmFaturado: integer(),
    valorPrevisto: dinheiro(),
    valorFinal: dinheiro(),
    abertaEm: timestamp({ withTimezone: true }).notNull().defaultNow(),
    prazo: date({ mode: 'date' }),
    concluidaEm: timestamp({ withTimezone: true }),
    criadoPor: text().notNull(),
    simulado,
    ...timestamps,
  },
  (t) => [index('ordens_servico_veiculo_idx').on(t.veiculoId)],
);

// --- checklist --------------------------------------------------------------------------

/** "Se a resposta for X, pede Y ou libera Z" (VALIDACAO-CLIENTE §3.7). */
export interface RegraChecklist {
  se: { item: string; resposta: string | number | boolean };
  /**
   * `abrir_chamado`: `alvo` = categoria do chamado; `se.resposta` = resposta que é problema
   * ('sim' | 'nao'; 'nok' em item OK/NOK). Sem `alvo`, só marca qual resposta é problema e
   * não abre chamado (F14: a gestão de frota edita isso em /configuracoes).
   */
  entao: 'pedir_foto' | 'pedir_item' | 'liberar' | 'bloquear' | 'abrir_chamado';
  alvo?: string;
}

/** Modelo de checklist configurável pelo gestor de frota. Versionado: editar = nova versão. */
export const checklistModelos = pgTable(
  'checklist_modelos',
  {
    id: uuid().primaryKey().defaultRandom(),
    codigo: text().notNull(),
    nome: text().notNull(),
    descricao: text(),
    categoria: checklistCategoria().notNull(),
    obrigatorio: boolean().notNull().default(true),
    /** Programação (F04): a cada N dias; null = situacional, sem agenda. */
    periodicidadeDias: integer(),
    toleranciaHoras: integer().notNull().default(0),
    versao: integer().notNull().default(1),
    ativo: boolean().notNull().default(true),
    regras: jsonb().$type<RegraChecklist[]>().notNull().default([]),
    atualizadoPor: text(),
    simulado,
    ...timestamps,
  },
  (t) => [unique('checklist_modelos_codigo_versao_uq').on(t.codigo, t.versao)],
);

export const checklistBlocos = pgTable(
  'checklist_blocos',
  {
    id: uuid().primaryKey().defaultRandom(),
    modeloId: uuid()
      .notNull()
      .references(() => checklistModelos.id, { onDelete: 'cascade' }),
    titulo: text().notNull(),
    ordem: integer().notNull(),
    ativo: boolean().notNull().default(true),
    simulado,
  },
  (t) => [index('checklist_blocos_modelo_idx').on(t.modeloId)],
);

export const checklistItens = pgTable(
  'checklist_itens',
  {
    id: uuid().primaryKey().defaultRandom(),
    blocoId: uuid()
      .notNull()
      .references(() => checklistBlocos.id, { onDelete: 'cascade' }),
    /** Chave estável usada nas respostas e nas regras. */
    codigo: text().notNull(),
    rotulo: text().notNull(),
    tipo: checklistItemTipo().notNull().default('ok_nok'),
    obrigatorio: boolean().notNull().default(false),
    /** Níveis para `tipo = nivel` (ex.: R, 1/4, 1/2, 3/4, C). */
    opcoes: jsonb().$type<string[]>(),
    ordem: integer().notNull(),
    ativo: boolean().notNull().default(true),
    simulado,
  },
  (t) => [index('checklist_itens_bloco_idx').on(t.blocoId)],
);

/** Foto exigida pelo modelo, com instrução e fotos-modelo para a IA comparar. */
export const checklistFotosExigidas = pgTable(
  'checklist_fotos_exigidas',
  {
    id: uuid().primaryKey().defaultRandom(),
    modeloId: uuid()
      .notNull()
      .references(() => checklistModelos.id, { onDelete: 'cascade' }),
    /** Ex.: frente, lateral_direita, painel_hodometro (POSICOES_FOTO) ou outra do gestor. */
    posicao: text().notNull(),
    rotulo: text().notNull(),
    instrucao: text().notNull(),
    /** Chaves no storage das fotos-modelo. */
    fotosModelo: jsonb().$type<string[]>().notNull().default([]),
    obrigatoria: boolean().notNull().default(true),
    ordem: integer().notNull(),
    ativo: boolean().notNull().default(true),
    simulado,
  },
  (t) => [index('checklist_fotos_exigidas_modelo_idx').on(t.modeloId)],
);

export interface ItemChecklist {
  item: string;
  status: 'ok' | 'nok';
  observacao?: string;
}
/** @deprecated use a tabela checklist_fotos. */
export interface FotoChecklist {
  posicao: string;
  url: string;
  sha256: string;
  capturadaEm: string;
  latitude: number | null;
  longitude: number | null;
}

/** Resultado da validação por IA de uma foto (checklist_fotos.validacao_ia_detalhe). */
export interface ValidacaoIaDetalhe {
  motivos: { codigo: string; mensagem: string }[];
  rotulos: { nome: string; confianca: number }[];
  qualidade: { brilho: number; nitidez: number; contraste: number } | null;
  placa_lida: string | null;
  km_lido: number | null;
  km_anterior: number | null;
  sha256: string;
  provedor: 'rekognition';
}

/** Checklist realizado. */
export const checklists = pgTable(
  'checklists',
  {
    id: uuid().primaryKey().defaultRandom(),
    veiculoId: uuid()
      .notNull()
      .references(() => veiculos.id),
    condutorId: uuid()
      .notNull()
      .references(() => condutores.id),
    modeloId: uuid().references(() => checklistModelos.id),
    modeloVersao: integer(),
    realizadoEm: timestamp({ withTimezone: true }).notNull(),
    km: integer(),
    itens: jsonb().$type<ItemChecklist[]>().notNull().default([]),
    /** Rótulos dos itens com problema (atalho do WhatsApp: "marcar só o que tem problema"). */
    itensNok: jsonb().$type<string[]>().notNull().default([]),
    /** Respostas livres por código de item (texto, número, nível). */
    respostas: jsonb().$type<Record<string, unknown>>().notNull().default({}),
    observacoes: text(),
    /** @deprecated legado; as fotos ficam em checklist_fotos. */
    fotos: jsonb().$type<FotoChecklist[]>().notNull().default([]),
    assinaturaUrl: text(),
    latitude: doublePrecision(),
    longitude: doublePrecision(),
    ...doAgente(),
    ...revisao(),
    /**
     * F04/C2: entrega em relação ao prazo semanal (sexta 17h). Independe da revisão R10:
     * fora do prazo entra `em_aprovacao` e vira `aprovado_automatico` em `aprovacaoAte`.
     */
    prazoSituacao: checklistPrazoSituacao().notNull().default('no_prazo'),
    aprovacaoAte: timestamp({ withTimezone: true }),
    aprovadoEm: timestamp({ withTimezone: true }),
    /** `sub` do Logto, `pessoa:<id>` (aprovação pelo agente) ou `sistema` (automática). */
    aprovadoPor: text(),
    /** Recusa da gestão (`prazo_situacao = 'recusado'`): invalidação lógica, nunca DELETE. */
    recusadoEm: timestamp({ withTimezone: true }),
    /** `sub` do Logto de quem recusou. */
    recusadoPor: text(),
    motivoRecusa: text(),
    simulado,
    criadoEm: timestamps.criadoEm,
  },
  (t) => [
    index('checklists_veiculo_realizado_idx').on(t.veiculoId, t.realizadoEm),
    index('checklists_aprovacao_ate_idx')
      .on(t.aprovacaoAte)
      .where(sql`${t.prazoSituacao} = 'em_aprovacao'`),
  ],
);

/** Foto do checklist. R5: chave no storage + SHA-256 + data + GPS; nunca o arquivo. */
export const checklistFotos = pgTable(
  'checklist_fotos',
  {
    id: uuid().primaryKey().defaultRandom(),
    checklistId: uuid()
      .notNull()
      .references(() => checklists.id, { onDelete: 'cascade' }),
    fotoExigidaId: uuid().references(() => checklistFotosExigidas.id),
    posicao: text().notNull(),
    chave: text().notNull(),
    sha256: char({ length: 64 }).notNull(),
    mimetype: text().notNull().default('image/jpeg'),
    tamanhoBytes: integer(),
    capturadaEm: timestamp({ withTimezone: true }).notNull(),
    latitude: doublePrecision(),
    longitude: doublePrecision(),
    /** F03: a própria coluna é a fila do worker de validação (toda foto nasce `pendente`). */
    validacaoIa: validacaoIaSituacao().notNull().default('pendente'),
    /** Resumo curto: mensagem do 1º motivo, `ok` ou o código de quem desistiu (ia_indisponivel). */
    validacaoIaMotivo: text(),
    validacaoIaEm: timestamp({ withTimezone: true }),
    /** Resultado da IA: motivos, rótulos, qualidade, placa e km lidos (sem o texto da foto). */
    validacaoIaDetalhe: jsonb().$type<ValidacaoIaDetalhe>(),
    validacaoIaTentativas: integer().notNull().default(0),
    /** Retentativa com espera crescente depois de erro do provedor. */
    validacaoIaProximaEm: timestamp({ withTimezone: true }),
    /** Reserva do worker (FOR UPDATE SKIP LOCKED); vencida em 5 min, outra instância pega. */
    validacaoIaProcessandoDesde: timestamp({ withTimezone: true }),
    ...revisao(),
    simulado,
    criadoEm: timestamps.criadoEm,
  },
  (t) => [
    index('checklist_fotos_checklist_idx').on(t.checklistId),
    index('checklist_fotos_validacao_fila_idx')
      .on(t.validacaoIaProximaEm)
      .where(sql`${t.validacaoIa} = 'pendente'`),
  ],
);

/** Dano visto no checklist ou na passagem (F07). IA sugere, pessoa confirma. */
export const danos = pgTable(
  'danos',
  {
    id: uuid().primaryKey().defaultRandom(),
    veiculoId: uuid()
      .notNull()
      .references(() => veiculos.id),
    checklistId: uuid().references(() => checklists.id),
    checklistFotoId: uuid().references(() => checklistFotos.id),
    posseId: uuid().references(() => possesVeiculo.id),
    condutorId: uuid().references(() => condutores.id),
    posicao: text(),
    descricao: text().notNull(),
    sugeridoPorIa: boolean().notNull().default(false),
    vistoEm: timestamp({ withTimezone: true }).notNull(),
    ...revisao(),
    simulado,
    ...timestamps,
  },
  (t) => [index('danos_veiculo_idx').on(t.veiculoId)],
);

/** Parte B do checklist: "peguei" (saída) e "devolvi" (retorno). */
export const utilizacoes = pgTable(
  'utilizacoes',
  {
    id: uuid().primaryKey().defaultRandom(),
    veiculoId: uuid()
      .notNull()
      .references(() => veiculos.id),
    condutorId: uuid()
      .notNull()
      .references(() => condutores.id),
    tipo: utilizacaoTipo().notNull(),
    /** No retorno, aponta para a saída correspondente. */
    saidaId: uuid().references((): AnyPgColumn => utilizacoes.id),
    km: integer().notNull(),
    combustivel: nivelCombustivel().notNull(),
    itinerario: text(),
    finalidade: text(),
    passageiros: integer(),
    /** Retorno: condutor declara que devolveu conforme a vistoria. */
    declaracaoDevolucao: boolean().notNull().default(false),
    latitude: doublePrecision(),
    longitude: doublePrecision(),
    registradoEm: timestamp({ withTimezone: true }).notNull().defaultNow(),
    ...doAgente(),
    simulado,
    criadoEm: timestamps.criadoEm,
  },
  (t) => [index('utilizacoes_veiculo_idx').on(t.veiculoId, t.registradoEm)],
);

// --- km, abastecimento e regras ---------------------------------------------------------

export const registrosKm = pgTable(
  'registros_km',
  {
    id: uuid().primaryKey().defaultRandom(),
    veiculoId: uuid()
      .notNull()
      .references(() => veiculos.id),
    condutorId: uuid().references(() => condutores.id),
    km: integer().notNull(),
    fonte: kmFonte().notNull(),
    fotoChave: text(),
    fotoSha256: char({ length: 64 }),
    registradoEm: timestamp({ withTimezone: true }).notNull().defaultNow(),
    ...doAgente(),
    ...revisao(),
    simulado,
    criadoEm: timestamps.criadoEm,
  },
  (t) => [index('registros_km_veiculo_idx').on(t.veiculoId, t.registradoEm)],
);

/** Transação de abastecimento (Prime). Recusada não entra em totais nem em consumo. */
export const abastecimentos = pgTable(
  'abastecimentos',
  {
    id: uuid().primaryKey().defaultRandom(),
    veiculoId: uuid()
      .notNull()
      .references(() => veiculos.id),
    condutorId: uuid().references(() => condutores.id),
    ocorridoEm: timestamp({ withTimezone: true }).notNull(),
    /** Nome do posto como veio (o cadastro fica em `postos`). */
    posto: text().notNull(),
    postoId: uuid().references((): AnyPgColumn => postos.id),
    cidade: text(),
    litros: litros().notNull(),
    valor: dinheiro().notNull(),
    /** R$/L cobrado (o Prime manda com muitas casas; guardamos 3). */
    precoLitro: numeric({ precision: 10, scale: 3, mode: 'number' }),
    km: integer(),
    /** Km da transação anterior do veículo, segundo o Prime. */
    kmAnterior: integer(),
    combustivel: combustivel().notNull(),
    /** Produto exato do Prime (ex.: "DIESEL S10", "GASOLINA ADITIVADA"). */
    produtoPrime: text(),
    status: abastecimentoStatus().notNull().default('aprovado'),
    motivoRecusa: text(),
    /** Código da regra que bloqueou (BLOQUEIOS_PRIME ou regra local, ex.: capacidade_tanque). */
    codigoBloqueio: text(),
    /** Texto exato da maquininha / `ParametroBloqueio` do Prime. */
    mensagemPrime: text(),
    /** `TipoVenda` do Prime (TEF, POS_NOVO, CANCELADO, ERRO 1234...). */
    tipoVendaPrime: text(),
    /** km/l calculado pelo próprio Prime (comparação com o nosso). */
    kmPorLitroPrime: litros(),
    emissaoCo2Kg: litros(),
    cartaoFinal: char({ length: 4 }),
    /** Id da transação no Prime (idempotência da importação). */
    transacaoPrimeId: text().unique(),
    origem: origem().notNull().default('prime'),
    importacaoId: uuid().references((): AnyPgColumn => importacoes.id),
    origemDado: origemDoDado(),
    simulado,
    ...timestamps,
  },
  (t) => [
    index('abastecimentos_veiculo_ocorrido_idx').on(t.veiculoId, t.ocorridoEm),
    index('abastecimentos_posto_idx').on(t.postoId),
  ],
);

/**
 * Posto da rede credenciada do Prime (vem do relatório de abastecimentos e da tabela de
 * preços da rede). É empresa: CNPJ, endereço e telefone são públicos, ficam como vieram.
 */
export const postos = pgTable('postos', {
  id: uuid().primaryKey().defaultRandom(),
  /** Só dígitos. */
  cnpj: char({ length: 14 }).notNull().unique(),
  nome: text().notNull(),
  razaoSocial: text(),
  endereco: text(),
  bairro: text(),
  cidade: text(),
  uf: char({ length: 2 }),
  telefone: text(),
  latitude: doublePrecision(),
  longitude: doublePrecision(),
  horarioFuncionamento: text(),
  /** STATUS da tabela da rede (ATIVO...). */
  situacaoRede: text(),
  /** Distância da rota em km, informada no Cadastro (Postos e preços). */
  distanciaKm: numeric({ precision: 8, scale: 1, mode: 'number' }),
  /** Selo dado pela gestão de frota no Cadastro; null = nenhum. */
  selo: seloPosto(),
  origemDado: origemDoDado(),
  simulado,
  ...timestamps,
});

/**
 * Preço por produto informado pelo posto ao Prime (tabela "Preços da Rede", `origem = 'rpa'`)
 * ou corrigido no Cadastro (`origem = 'manual'`, `atualizadoEm` = hora da correção). O preço
 * vigente é a linha mais recente de cada (posto, produto), de qualquer origem.
 */
export const precosPostos = pgTable(
  'precos_postos',
  {
    id: uuid().primaryKey().defaultRandom(),
    postoId: uuid()
      .notNull()
      .references(() => postos.id),
    produto: produtoPosto().notNull(),
    preco: numeric({ precision: 10, scale: 3, mode: 'number' }).notNull(),
    /** "DATA ATUALIZAÇÃO POSTO": quando o posto mudou o preço. */
    atualizadoEm: timestamp({ withTimezone: true }).notNull(),
    /** Dia da coleta do relatório (pasta precos_rede/AAAA-MM-DD). */
    coletadoEm: date({ mode: 'date' }).notNull(),
    importacaoId: uuid().references((): AnyPgColumn => importacoes.id),
    origem: origemPreco().notNull().default('rpa'),
    origemDado: origemDoDado(),
    simulado,
    criadoEm: timestamps.criadoEm,
  },
  (t) => [
    unique('precos_postos_posto_produto_atualizado_uq').on(t.postoId, t.produto, t.atualizadoEm),
    index('precos_postos_produto_idx').on(t.produto, t.atualizadoEm),
  ],
);

/** Comprovante enviado pelo condutor (foto do cupom), para conferir com o Prime. */
export const comprovantesAbastecimento = pgTable(
  'comprovantes_abastecimento',
  {
    id: uuid().primaryKey().defaultRandom(),
    veiculoId: uuid()
      .notNull()
      .references(() => veiculos.id),
    condutorId: uuid()
      .notNull()
      .references(() => condutores.id),
    abastecimentoId: uuid().references(() => abastecimentos.id),
    observacao: text().notNull(),
    litros: litros(),
    valor: dinheiro(),
    km: integer(),
    fotoChave: text(),
    fotoSha256: char({ length: 64 }),
    fotoMimetype: text(),
    registradoEm: timestamp({ withTimezone: true }).notNull().defaultNow(),
    ...doAgente(),
    ...revisao(),
    simulado,
    criadoEm: timestamps.criadoEm,
  },
  (t) => [index('comprovantes_veiculo_idx').on(t.veiculoId)],
);

export interface FaixaKmL {
  min: number;
  max: number;
}

/**
 * F14: regras de abastecimento editáveis (padrão do manual de bloqueios). A mais específica
 * vale: veículo > filial > geral.
 */
export const regrasAbastecimento = pgTable(
  'regras_abastecimento',
  {
    id: uuid().primaryKey().defaultRandom(),
    escopo: regraEscopo().notNull().default('geral'),
    filialId: uuid().references(() => filiais.id),
    veiculoId: uuid().references(() => veiculos.id),
    /** Regra 3: janela permitida, no fuso abaixo. */
    horaInicio: time().notNull().default('05:00'),
    horaFim: time().notNull().default('21:00'),
    fusoHorario: text().notNull().default('America/Cuiaba'),
    /** Regra 4: minutos entre abastecimentos do mesmo condutor e veículo. */
    intervaloMinimoMin: integer().notNull().default(120),
    /** Regra 6: máximo por dia. */
    maxPorDia: integer().notNull().default(3),
    /** Regra 1: faixa de km/l por combustível. */
    faixasKmL: jsonb()
      .$type<Partial<Record<'gasolina' | 'etanol' | 'diesel', FaixaKmL>>>()
      .notNull()
      .default({}),
    ativo: boolean().notNull().default(true),
    versao: integer().notNull().default(1),
    atualizadoPor: text(),
    simulado,
    ...timestamps,
  },
  (t) => [index('regras_abastecimento_escopo_idx').on(t.escopo, t.filialId, t.veiculoId)],
);

/** Liberação de emergência pedida pelo condutor e aprovada por um gestor (F04). */
export const liberacoesAbastecimento = pgTable(
  'liberacoes_abastecimento',
  {
    id: uuid().primaryKey().defaultRandom(),
    veiculoId: uuid()
      .notNull()
      .references(() => veiculos.id),
    condutorId: uuid().references(() => condutores.id),
    litrosMax: litros(),
    validaAte: timestamp({ withTimezone: true }).notNull(),
    motivo: text().notNull(),
    solicitadaEm: timestamp({ withTimezone: true }).notNull().defaultNow(),
    ...doAgente(),
    ...revisao(),
    simulado,
    ...timestamps,
  },
  (t) => [index('liberacoes_veiculo_idx').on(t.veiculoId)],
);

/** Histórico de bloqueio e liberação do cartão no Prime. */
export const eventosCartao = pgTable(
  'eventos_cartao',
  {
    id: uuid().primaryKey().defaultRandom(),
    veiculoId: uuid()
      .notNull()
      .references(() => veiculos.id),
    acao: cartaoAcao().notNull(),
    motivo: text().notNull(),
    origem: origem().notNull().default('sistema'),
    executadoPor: text().notNull(),
    executadoEm: timestamp({ withTimezone: true }).notNull().defaultNow(),
    sucesso: boolean().notNull(),
    respostaPrime: jsonb(),
    simulado,
  },
  (t) => [index('eventos_cartao_veiculo_idx').on(t.veiculoId, t.executadoEm)],
);

/**
 * Avisos do checklist semanal já mandados ao agente (C1): `idEvento` determinístico evita
 * repetir o aviso. Não guarda telefone nem nome (LGPD).
 */
export const checklistAvisos = pgTable('checklist_avisos', {
  idEvento: text().primaryKey(),
  tipo: text().notNull(),
  veiculoId: uuid()
    .notNull()
    .references(() => veiculos.id),
  criadoEm: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

// --- manutenção, multas, documentos -----------------------------------------------------

export const manutencoes = pgTable('manutencoes', {
  id: uuid().primaryKey().defaultRandom(),
  veiculoId: uuid()
    .notNull()
    .references(() => veiculos.id),
  ordemServicoId: uuid().references(() => ordensServico.id),
  tipo: manutencaoTipo().notNull(),
  descricao: text().notNull(),
  prestador: text(),
  custo: numeric({ precision: 12, scale: 2 }).notNull(),
  /** Ex.: 'Localiza (contrato)', 'Franquia', 'Amazônia Máquinas'. */
  quemPagou: text(),
  km: integer(),
  data: date({ mode: 'date' }).notNull(),
  simulado,
  ...timestamps,
});

/** Revisões programadas (por km ou data) que o agente informa ao condutor. */
export const revisoesProgramadas = pgTable(
  'revisoes_programadas',
  {
    id: uuid().primaryKey().defaultRandom(),
    veiculoId: uuid()
      .notNull()
      .references(() => veiculos.id),
    descricao: text().notNull(),
    kmPrevisto: integer(),
    dataPrevista: date({ mode: 'date' }),
    realizada: boolean().notNull().default(false),
    manutencaoId: uuid().references(() => manutencoes.id),
    simulado,
    ...timestamps,
  },
  (t) => [index('revisoes_programadas_veiculo_idx').on(t.veiculoId)],
);

export const multas = pgTable('multas', {
  id: uuid().primaryKey().defaultRandom(),
  veiculoId: uuid()
    .notNull()
    .references(() => veiculos.id),
  condutorId: uuid().references(() => condutores.id),
  dataInfracao: timestamp({ withTimezone: true }).notNull(),
  codigoInfracao: text(),
  /** Auto de infração (AIT). */
  ait: text(),
  local: text(),
  descricao: text().notNull(),
  valor: numeric({ precision: 12, scale: 2 }).notNull(),
  prazoRecurso: date({ mode: 'date' }),
  /** Prazo para indicar o condutor. */
  prazoIndicacao: date({ mode: 'date' }),
  status: multaStatus().notNull().default('recebida'),
  importacaoId: uuid().references((): AnyPgColumn => importacoes.id),
  simulado,
  ...timestamps,
});

/** Documentos com vencimento (CRLV do veículo, CNH da pessoa, faturas...). */
export const documentos = pgTable('documentos', {
  id: uuid().primaryKey().defaultRandom(),
  veiculoId: uuid().references(() => veiculos.id),
  condutorId: uuid().references(() => condutores.id),
  tipo: documentoTipo().notNull(),
  descricao: text(),
  vencimento: date({ mode: 'date' }),
  /** F17: dias antes do vencimento para mandar o documento novo. */
  prazoEnvioDias: integer().notNull().default(30),
  /** Chave do objeto no storage (null = ainda não enviado). */
  url: text(),
  sha256: char({ length: 64 }),
  mimetype: text(),
  enviadoEm: timestamp({ withTimezone: true }),
  ...revisao(),
  simulado,
  ...timestamps,
});

// --- importação, rastreamento e fechamento ----------------------------------------------

export interface ErroImportacao {
  linha: number;
  placa?: string;
  mensagem: string;
}

export const importacoes = pgTable(
  'importacoes',
  {
    id: uuid().primaryKey().defaultRandom(),
    fonte: importacaoFonte().notNull(),
    situacao: importacaoSituacao().notNull().default('recebida'),
    arquivoNome: text().notNull(),
    arquivoChave: text(),
    sha256: char({ length: 64 }).notNull(),
    /** Primeiro dia do mês de competência. */
    competencia: date({ mode: 'date' }),
    linhasTotal: integer().notNull().default(0),
    linhasValidas: integer().notNull().default(0),
    linhasErro: integer().notNull().default(0),
    linhasDuplicadas: integer().notNull().default(0),
    erros: jsonb().$type<ErroImportacao[]>().notNull().default([]),
    /** Linhas gravadas com ressalva (campo descartado, valor fora do limite); sem valor pessoal. */
    avisos: jsonb().$type<ErroImportacao[]>().notNull().default([]),
    mapeamento: jsonb().$type<Record<string, string>>(),
    enviadoPor: text().notNull(),
    simulado,
    ...timestamps,
  },
  (t) => [index('importacoes_fonte_idx').on(t.fonte, t.criadoEm)],
);

/** Mapa de colunas salvo por fornecedor (trocar de rastreador = trocar de mapa). */
export const mapeamentosImportacao = pgTable('mapeamentos_importacao', {
  id: uuid().primaryKey().defaultRandom(),
  fonte: importacaoFonte().notNull().unique(),
  colunas: jsonb().$type<Record<string, string>>().notNull(),
  atualizadoPor: text(),
  ...timestamps,
});

/** km rodado por dia vindo do rastreador (Mobi7, SigaSul), para a conciliação (F06). */
export const rastreamentosKm = pgTable(
  'rastreamentos_km',
  {
    id: uuid().primaryKey().defaultRandom(),
    veiculoId: uuid()
      .notNull()
      .references(() => veiculos.id),
    data: date({ mode: 'date' }).notNull(),
    kmRodado: integer().notNull(),
    fonte: importacaoFonte().notNull(),
    importacaoId: uuid().references(() => importacoes.id),
    simulado,
    criadoEm: timestamps.criadoEm,
  },
  (t) => [unique('rastreamentos_km_veiculo_data_fonte_uq').on(t.veiculoId, t.data, t.fonte)],
);

/**
 * F06: divergência de km de um veículo no mês conferida e aprovada por uma pessoa (R10). Guarda
 * os km de cada fonte no momento da aprovação; a trilha fica no audit_log
 * (`conciliacao.aprovada`). Uma por veículo e mês: aprovar de novo atualiza.
 */
export const conciliacoesKm = pgTable(
  'conciliacoes_km',
  {
    id: uuid().primaryKey().defaultRandom(),
    veiculoId: uuid()
      .notNull()
      .references(() => veiculos.id),
    /** Primeiro dia do mês. */
    competencia: date({ mode: 'date' }).notNull(),
    kmAbastecido: integer(),
    kmRastreado: integer(),
    kmFaturado: integer(),
    /** Maior desvio entre as fontes, em %, no momento da aprovação. */
    maiorDesvioPct: numeric({ precision: 7, scale: 1, mode: 'number' }),
    justificativa: text().notNull(),
    aprovadoPor: text().notNull(),
    aprovadoEm: timestamp({ withTimezone: true }).notNull(),
    simulado,
    ...timestamps,
  },
  (t) => [unique('conciliacoes_km_veiculo_competencia_uq').on(t.veiculoId, t.competencia)],
);

export interface DivergenciaFechamento {
  tipo: string;
  descricao: string;
  valor?: number;
}

/** Fechamento mensal por filial (F05). */
export const fechamentosMensais = pgTable(
  'fechamentos_mensais',
  {
    id: uuid().primaryKey().defaultRandom(),
    competencia: date({ mode: 'date' }).notNull(),
    filialId: uuid()
      .notNull()
      .references(() => filiais.id),
    situacao: fechamentoSituacao().notNull().default('coletando'),
    totalFaturas: dinheiro(),
    totalNotas: dinheiro(),
    totalPrime: dinheiro(),
    divergencias: jsonb().$type<DivergenciaFechamento[]>().notNull().default([]),
    pdfChave: text(),
    pdfSha256: char({ length: 64 }),
    assinadoPor: text(),
    assinadoEm: timestamp({ withTimezone: true }),
    enviadoEm: timestamp({ withTimezone: true }),
    simulado,
    ...timestamps,
  },
  (t) => [unique('fechamentos_competencia_filial_uq').on(t.competencia, t.filialId)],
);

/**
 * Orçamento da frota: unidade (filial) × área/centro de custo × categoria × mês, com previsto
 * e realizado. O realizado de combustível no cartão vem do Prime; o de `financeiro_local`
 * (fora do cartão) e o das locadoras são lançados ou importados. Manutenção predial da
 * planilha do cliente NÃO entra aqui.
 */
export const orcamentos = pgTable(
  'orcamentos',
  {
    id: uuid().primaryKey().defaultRandom(),
    empresaId: uuid().references(() => empresas.id),
    filialId: uuid()
      .notNull()
      .references(() => filiais.id),
    /** Área / centro de custo (subunidades.tipo = centro_custo). */
    centroCustoId: uuid()
      .notNull()
      .references(() => subunidades.id),
    categoria: orcamentoCategoria().notNull(),
    origem: orcamentoOrigem().notNull(),
    /** Primeiro dia do mês. */
    competencia: date({ mode: 'date' }).notNull(),
    previsto: dinheiro().notNull().default(0),
    /** Null = ainda não apurado. */
    realizado: dinheiro(),
    importacaoId: uuid().references(() => importacoes.id),
    atualizadoPor: text(),
    simulado,
    ...timestamps,
  },
  (t) => [
    unique('orcamentos_linha_uq').on(
      t.filialId,
      t.centroCustoId,
      t.categoria,
      t.origem,
      t.competencia,
    ),
  ],
);

/**
 * F13: metas mensais por filial × departamento, cadastradas no sistema. `filialId` null = todas
 * as filiais; `departamentoId` null = padrão para departamento sem meta própria. Vale a mais
 * específica vigente (`resolverMeta` em @frota/domain).
 */
export const metas = pgTable(
  'metas',
  {
    id: uuid().primaryKey().defaultRandom(),
    filialId: uuid().references(() => filiais.id),
    departamentoId: uuid().references(() => departamentos.id),
    /** 1º dia do mês a partir do qual vale. */
    competenciaInicio: date({ mode: 'date' }).notNull(),
    combustivelLitrosMes: numeric({ precision: 10, scale: 2, mode: 'number' }).notNull(),
    manutencaoReaisMes: numeric({ precision: 12, scale: 2, mode: 'number' }).notNull(),
    custoKmReais: numeric({ precision: 8, scale: 2, mode: 'number' }).notNull(),
    checklistEmDiaPct: integer().notNull().default(90),
    ativo: boolean().notNull().default(true),
    atualizadoPor: text(),
    simulado,
    ...timestamps,
  },
  (t) => [
    unique('metas_chave_uq')
      .on(t.filialId, t.departamentoId, t.competenciaInicio)
      .nullsNotDistinct(),
    index('metas_departamento_filial_idx').on(t.departamentoId, t.filialId),
  ],
);

// --- auditoria --------------------------------------------------------------------------

/**
 * R4: trilha de auditoria append-only. A migração 0001 cria triggers que impedem
 * UPDATE/DELETE/TRUNCATE nesta tabela.
 */
export const auditLog = pgTable(
  'audit_log',
  {
    id: bigint({ mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    ocorridoEm: timestamp({ withTimezone: true }).notNull().defaultNow(),
    /** `sub` do Logto, ou 'sistema' / 'seed'. */
    atorId: text().notNull(),
    /** Ex.: 'veiculo.atualizado', 'importacao.csv', 'fechamento.aprovado'. */
    acao: text().notNull(),
    entidade: text().notNull(),
    entidadeId: text(),
    /** 'web' | 'api' | 'importacao' | 'sistema' | 'seed' */
    origem: text().notNull(),
    dados: jsonb(),
  },
  (t) => [
    index('audit_log_entidade_idx').on(t.entidade, t.entidadeId),
    index('audit_log_ocorrido_idx').on(t.ocorridoEm),
  ],
);
