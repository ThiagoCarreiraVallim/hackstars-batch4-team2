// DTOs de ordens de serviço (cadastro manual pela gestão), manutenções e revisões
// programadas. Datas de calendário (prazo, data, data_prevista) entram e saem como AAAA-MM-DD.
import {
  MANUTENCAO_TIPOS,
  ORDEM_SERVICO_SITUACOES,
  ORDEM_SERVICO_TIPOS,
  PRIORIDADES,
  manutencaoSchema,
} from '@frota/domain';
import { z } from 'zod';
import { booleanoConsulta, diaSchema, paginacao, textoOpcional } from '../comum/consulta';

const vencimentoSchema = z.object({
  situacao: z.enum(['vencido', 'vencendo', 'em_dia', 'sem_data']),
  dias: z.number().int().nullable(),
  motivo: z.string(),
});
const dinheiro = z.number().nonnegative().max(10_000_000);
const km = z.number().int().nonnegative().max(5_000_000);
const naoVazio = <T extends object>(v: T) => Object.keys(v).length > 0;
const MSG_VAZIO = 'Informe ao menos um campo.';

// --- ordens de serviço -----------------------------------------------------------------

export const filtrosOrdensSchema = z.object({
  veiculoId: z.uuid().optional(),
  filialId: z.uuid().optional(),
  situacao: z.enum(ORDEM_SERVICO_SITUACOES).optional(),
  tipo: z.enum(ORDEM_SERVICO_TIPOS).optional(),
  prioridade: z.enum(PRIORIDADES).optional(),
  /** Abertas a partir de (AAAA-MM-DD). */
  desde: diaSchema.optional(),
  ate: diaSchema.optional(),
  /** Trecho do código ou do título. */
  busca: z.string().trim().min(1).max(80).optional(),
  ...paginacao,
});
export type FiltrosOrdens = z.output<typeof filtrosOrdensSchema>;

const camposOrdem = {
  tipo: z.enum(ORDEM_SERVICO_TIPOS),
  prioridade: z.enum(PRIORIDADES),
  veiculoId: z.uuid().nullable(),
  filialId: z.uuid().nullable(),
  chamadoId: z.uuid().nullable(),
  titulo: z.string().trim().min(1).max(200),
  descricao: textoOpcional(4000),
  prestador: textoOpcional(200),
  responsavel: textoOpcional(200),
  km: km.nullable(),
  /** F06: km faturado ao cliente (OS de serviço). */
  kmFaturado: km.nullable(),
  valorPrevisto: dinheiro.nullable(),
  prazo: diaSchema.nullable(),
};

export const criarOrdemSchema = z
  .object(camposOrdem)
  .partial()
  .required({ tipo: true, titulo: true })
  .extend({ prioridade: camposOrdem.prioridade.default('media') });
export type CriarOrdem = z.output<typeof criarOrdemSchema>;

export const atualizarOrdemSchema = z
  .object({
    ...camposOrdem,
    situacao: z.enum(ORDEM_SERVICO_SITUACOES),
    valorFinal: dinheiro.nullable(),
  })
  .partial()
  .refine(naoVazio, MSG_VAZIO);
export type AtualizarOrdem = z.output<typeof atualizarOrdemSchema>;

export const ordemRespostaSchema = z.object({
  id: z.uuid(),
  codigo: z.string(),
  tipo: z.enum(ORDEM_SERVICO_TIPOS),
  situacao: z.enum(ORDEM_SERVICO_SITUACOES),
  prioridade: z.enum(PRIORIDADES),
  veiculoId: z.uuid().nullable(),
  placa: z.string().nullable(),
  filialId: z.uuid().nullable(),
  chamadoId: z.uuid().nullable(),
  /** Protocolo do chamado de origem (OS-AAAAMMDD-NNNN), para a tela. */
  chamadoProtocolo: z.string().nullable(),
  atendimentoId: z.uuid().nullable(),
  titulo: z.string(),
  descricao: z.string().nullable(),
  prestador: z.string().nullable(),
  responsavel: z.string().nullable(),
  km: z.number().int().nullable(),
  kmFaturado: z.number().int().nullable(),
  valorPrevisto: z.number().nullable(),
  valorFinal: z.number().nullable(),
  abertaEm: z.date(),
  prazo: z.string().nullable().describe('AAAA-MM-DD'),
  /** Prazo da OS (só para OS não concluída/cancelada). */
  prazoSituacao: vencimentoSchema.nullable(),
  concluidaEm: z.date().nullable(),
  criadoPor: z.string(),
  /** Nome de quem abriu (tabela `usuarios`); null = token de serviço ou usuário sem nome. */
  criadoPorNome: z.string().nullable(),
  simulado: z.boolean(),
  criadoEm: z.date(),
  atualizadoEm: z.date(),
});
export type OrdemResposta = z.output<typeof ordemRespostaSchema>;
/** Linha do repositório; `departamentoId` (do veículo) serve só ao escopo C4. */
export type OrdemLinha = Omit<OrdemResposta, 'prazo' | 'prazoSituacao'> & {
  prazo: Date | null;
  departamentoId: string | null;
};

// --- manutenções -----------------------------------------------------------------------

export const filtrosManutencoesSchema = z.object({
  veiculoId: z.uuid().optional(),
  ordemServicoId: z.uuid().optional(),
  tipo: z.enum(MANUTENCAO_TIPOS).optional(),
  desde: diaSchema.optional(),
  ate: diaSchema.optional(),
  ...paginacao,
});
export type FiltrosManutencoes = z.output<typeof filtrosManutencoesSchema>;

const m = manutencaoSchema.shape;
const camposManutencao = {
  veiculoId: m.veiculoId,
  ordemServicoId: z.uuid().nullable(),
  tipo: m.tipo,
  descricao: z.string().trim().min(1).max(2000),
  prestador: textoOpcional(200),
  custo: dinheiro,
  /** Ex.: 'Localiza (contrato)', 'Franquia', 'Amazônia Máquinas'. */
  quemPagou: textoOpcional(200),
  km: km.nullable(),
  data: diaSchema,
};

export const criarManutencaoSchema = z
  .object(camposManutencao)
  .partial({ ordemServicoId: true, prestador: true, quemPagou: true, km: true })
  .extend({
    /** Marca esta revisão programada como realizada por esta manutenção. */
    revisaoProgramadaId: z.uuid().optional(),
  });
export type CriarManutencao = z.output<typeof criarManutencaoSchema>;

export const atualizarManutencaoSchema = z
  .object(camposManutencao)
  .omit({ veiculoId: true })
  .partial()
  .refine(naoVazio, MSG_VAZIO);
export type AtualizarManutencao = z.output<typeof atualizarManutencaoSchema>;

export const manutencaoRespostaSchema = z.object({
  id: z.uuid(),
  veiculoId: z.uuid(),
  placa: z.string(),
  ordemServicoId: z.uuid().nullable(),
  tipo: z.enum(MANUTENCAO_TIPOS),
  descricao: z.string(),
  prestador: z.string().nullable(),
  custo: z.number(),
  quemPagou: z.string().nullable(),
  km: z.number().int().nullable(),
  data: z.string().describe('AAAA-MM-DD'),
  simulado: z.boolean(),
  criadoEm: z.date(),
  atualizadoEm: z.date(),
});
export type ManutencaoResposta = z.output<typeof manutencaoRespostaSchema>;
export type ManutencaoLinha = Omit<ManutencaoResposta, 'data'> & { data: Date };

// --- revisões programadas --------------------------------------------------------------

export const filtrosRevisoesSchema = z.object({
  veiculoId: z.uuid().optional(),
  filialId: z.uuid().optional(),
  realizada: booleanoConsulta.optional(),
  /** alerta = vencida ou vencendo (por data ou km). */
  vencimento: z.enum(['vencido', 'vencendo', 'alerta', 'em_dia']).optional(),
  diasAlerta: z.coerce.number().int().min(0).max(365).default(30),
  kmAlerta: z.coerce.number().int().min(0).max(100_000).default(1000),
  ...paginacao,
});
export type FiltrosRevisoes = z.output<typeof filtrosRevisoesSchema>;

export const criarRevisaoSchema = z
  .object({
    veiculoId: z.uuid(),
    descricao: z.string().trim().min(1).max(500),
    kmPrevisto: km.nullable().optional(),
    dataPrevista: diaSchema.nullable().optional(),
  })
  .refine((r) => r.kmPrevisto != null || r.dataPrevista != null, {
    message: 'Informe km_previsto ou data_prevista.',
    path: ['kmPrevisto'],
  });
export type CriarRevisao = z.output<typeof criarRevisaoSchema>;

export const atualizarRevisaoSchema = z
  .object({
    descricao: z.string().trim().min(1).max(500),
    kmPrevisto: km.nullable(),
    dataPrevista: diaSchema.nullable(),
    realizada: z.boolean(),
    manutencaoId: z.uuid().nullable(),
  })
  .partial()
  .refine(naoVazio, MSG_VAZIO);
export type AtualizarRevisao = z.output<typeof atualizarRevisaoSchema>;

/** Contrato do agente (backend/modelos.py › Revisao) + situação calculada. */
export const revisaoRespostaSchema = z.object({
  id: z.uuid(),
  veiculoId: z.uuid(),
  placa: z.string(),
  kmAtual: z.number().int(),
  descricao: z.string(),
  kmPrevisto: z.number().int().nullable(),
  dataPrevista: z.string().nullable().describe('AAAA-MM-DD'),
  realizada: z.boolean(),
  manutencaoId: z.uuid().nullable(),
  vencimento: vencimentoSchema.extend({ kmRestante: z.number().int().nullable() }),
  simulado: z.boolean(),
  criadoEm: z.date(),
  atualizadoEm: z.date(),
});
export type RevisaoResposta = z.output<typeof revisaoRespostaSchema>;
export type RevisaoLinha = Omit<RevisaoResposta, 'dataPrevista' | 'vencimento'> & {
  dataPrevista: Date | null;
  filialId: string;
};
