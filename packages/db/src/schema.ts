// Schema do Postgres (Drizzle, colunas em snake_case via `casing`). Espelha @frota/domain;
// schema.test.ts garante que os enums não divergem. Não importe outros pacotes aqui:
// o drizzle-kit carrega este arquivo isolado.
import {
  bigint,
  boolean,
  char,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

export const contratoTipo = pgEnum('contrato_tipo', ['proprio', 'localiza', 'transamerica']);
export const veiculoSituacao = pgEnum('veiculo_situacao', [
  'ativo',
  'manutencao',
  'bloqueado',
  'inativo',
]);
export const departamentoCodigo = pgEnum('departamento_codigo', [
  'servicos',
  'comercial',
  'pecas',
  'administrativo',
]);
export const chamadoStatus = pgEnum('chamado_status', [
  'aberto',
  'em_andamento',
  'aguardando',
  'resolvido',
  'cancelado',
]);
export const prioridade = pgEnum('prioridade', ['baixa', 'media', 'alta', 'critica']);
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
]);

const timestamps = {
  criadoEm: timestamp({ withTimezone: true }).notNull().defaultNow(),
  atualizadoEm: timestamp({ withTimezone: true }).notNull().defaultNow(),
};
/** true = dado gerado pelo seed (simulado), nunca dado real. */
const simulado = boolean().notNull().default(false);

export const filiais = pgTable('filiais', {
  id: uuid().primaryKey().defaultRandom(),
  nome: text().notNull(),
  cidade: text().notNull(),
  uf: char({ length: 2 }).notNull().default('MT'),
  simulado,
  ...timestamps,
});

export const departamentos = pgTable('departamentos', {
  id: uuid().primaryKey().defaultRandom(),
  codigo: departamentoCodigo().notNull().unique(),
  nome: text().notNull(),
});

export const condutores = pgTable('condutores', {
  id: uuid().primaryKey().defaultRandom(),
  nome: text().notNull(),
  /** LGPD: só dígitos; exibir mascarado (mascararCpf). */
  cpf: char({ length: 11 }).notNull().unique(),
  /** LGPD: só dígitos; exibir mascarado (mascararCnh). */
  cnh: char({ length: 11 }).notNull(),
  cnhValidade: date({ mode: 'date' }).notNull(),
  filialId: uuid()
    .notNull()
    .references(() => filiais.id),
  ativo: boolean().notNull().default(true),
  simulado,
  ...timestamps,
});

export const veiculos = pgTable(
  'veiculos',
  {
    id: uuid().primaryKey().defaultRandom(),
    placa: text().notNull().unique(),
    marca: text().notNull(),
    modelo: text().notNull(),
    ano: integer().notNull(),
    filialId: uuid()
      .notNull()
      .references(() => filiais.id),
    departamentoId: uuid()
      .notNull()
      .references(() => departamentos.id),
    condutorId: uuid().references(() => condutores.id),
    situacao: veiculoSituacao().notNull().default('ativo'),
    kmAtual: integer().notNull().default(0),
    simulado,
    ...timestamps,
  },
  (t) => [index('veiculos_filial_idx').on(t.filialId)],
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

export interface ItemChecklist {
  item: string;
  status: 'ok' | 'nok';
  observacao?: string;
}
export interface FotoChecklist {
  posicao: string;
  url: string;
  sha256: string;
  capturadaEm: string;
  latitude: number | null;
  longitude: number | null;
}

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
    realizadoEm: timestamp({ withTimezone: true }).notNull(),
    km: integer().notNull(),
    itens: jsonb().$type<ItemChecklist[]>().notNull(),
    /** R5: cada foto leva sha256 + data + GPS. */
    fotos: jsonb().$type<FotoChecklist[]>().notNull(),
    assinaturaUrl: text(),
    latitude: doublePrecision(),
    longitude: doublePrecision(),
    criadoEm: timestamps.criadoEm,
  },
  (t) => [index('checklists_veiculo_realizado_idx').on(t.veiculoId, t.realizadoEm)],
);

export const chamados = pgTable('chamados', {
  id: uuid().primaryKey().defaultRandom(),
  veiculoId: uuid().references(() => veiculos.id),
  abertoPor: text().notNull(),
  canal: text().notNull(),
  categoria: text().notNull(),
  prioridade: prioridade().notNull().default('media'),
  status: chamadoStatus().notNull().default('aberto'),
  slaHoras: integer().notNull(),
  responsavel: text(),
  descricao: text().notNull(),
  abertoEm: timestamp({ withTimezone: true }).notNull().defaultNow(),
  ...timestamps,
});

export const manutencoes = pgTable('manutencoes', {
  id: uuid().primaryKey().defaultRandom(),
  veiculoId: uuid()
    .notNull()
    .references(() => veiculos.id),
  tipo: manutencaoTipo().notNull(),
  descricao: text().notNull(),
  prestador: text(),
  custo: numeric({ precision: 12, scale: 2 }).notNull(),
  km: integer(),
  data: date({ mode: 'date' }).notNull(),
  ...timestamps,
});

export const multas = pgTable('multas', {
  id: uuid().primaryKey().defaultRandom(),
  veiculoId: uuid()
    .notNull()
    .references(() => veiculos.id),
  condutorId: uuid().references(() => condutores.id),
  dataInfracao: timestamp({ withTimezone: true }).notNull(),
  codigoInfracao: text(),
  descricao: text().notNull(),
  valor: numeric({ precision: 12, scale: 2 }).notNull(),
  prazoRecurso: date({ mode: 'date' }),
  status: multaStatus().notNull().default('recebida'),
  ...timestamps,
});

export const documentos = pgTable('documentos', {
  id: uuid().primaryKey().defaultRandom(),
  veiculoId: uuid().references(() => veiculos.id),
  tipo: documentoTipo().notNull(),
  descricao: text(),
  vencimento: date({ mode: 'date' }),
  /** Chave do objeto no bucket S3. */
  url: text().notNull(),
  sha256: char({ length: 64 }).notNull(),
  ...timestamps,
});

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
