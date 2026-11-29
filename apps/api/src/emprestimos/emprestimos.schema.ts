// DTOs do empréstimo entre departamentos (F01, #45). Entram e saem em snake_case no JSON
// (ZodPipe / SnakeCaseInterceptor); aqui dentro, camelCase.
import {
  EMPRESTIMO_DIAS_MAX,
  EMPRESTIMO_DIAS_MIN,
  EMPRESTIMO_SITUACOES,
  NIVEIS_COMBUSTIVEL,
} from '@frota/domain';
import { z } from 'zod';
import { fotoChecklistSchema } from '../checklists/checklists.schema';

export const ACOES_EMPRESTIMO = [
  'autorizar',
  'recusar',
  'designar_saida',
  'pedir_devolucao',
  'cancelar',
] as const;
export type AcaoPermitida = (typeof ACOES_EMPRESTIMO)[number];

export const ETAPAS = ['saida', 'devolucao'] as const;
export type Etapa = (typeof ETAPAS)[number];

const MSG_DIAS = `Informe de ${EMPRESTIMO_DIAS_MIN} a ${EMPRESTIMO_DIAS_MAX} dias.`;

export const filtrosEmprestimosSchema = z.object({
  situacao: z.enum(EMPRESTIMO_SITUACOES).optional(),
  departamentoId: z.uuid().optional(),
  veiculoId: z.uuid().optional(),
});
export type FiltrosEmprestimos = z.output<typeof filtrosEmprestimosSchema>;

export const filtrosDisponiveisSchema = z.object({
  paraDepartamentoId: z.uuid().optional(),
  /** Cascata do protótipo v14: filial do veículo. Sem ela, todas. */
  filialId: z.uuid().optional(),
});
export type FiltrosDisponiveis = z.output<typeof filtrosDisponiveisSchema>;

export const filtrosEquipeSchema = z.object({
  departamentoId: z.uuid(),
  filialId: z.uuid().optional(),
});
export type FiltrosEquipe = z.output<typeof filtrosEquipeSchema>;

export const criarEmprestimoSchema = z.object({
  veiculoId: z.uuid({ message: 'Escolha o veículo.' }),
  paraDepartamentoId: z.uuid({ message: 'Escolha o departamento.' }),
  condutorId: z.uuid({ message: 'Escolha quem da sua equipe vai usar.' }),
  dias: z.coerce
    .number({ message: MSG_DIAS })
    .int(MSG_DIAS)
    .min(EMPRESTIMO_DIAS_MIN, MSG_DIAS)
    .max(EMPRESTIMO_DIAS_MAX, MSG_DIAS),
  motivo: z.string().trim().min(1, 'Informe o motivo.').max(500),
});
export type CriarEmprestimo = z.output<typeof criarEmprestimoSchema>;

export const autorizacaoSchema = z.object({
  aprovado: z.boolean(),
  motivo: z.string().trim().max(500).optional(),
});
export type Autorizacao = z.output<typeof autorizacaoSchema>;

export const designacaoSchema = z.object({
  etapa: z.enum(ETAPAS),
  executorId: z.uuid({ message: 'Escolha quem vai fazer o checklist.' }),
});
export type Designacao = z.output<typeof designacaoSchema>;

export const checklistEmprestimoSchema = z.object({
  etapa: z.enum(ETAPAS),
  km: z.number().int().min(0).max(5_000_000).nullish(),
  nivelCombustivel: z.enum(NIVEIS_COMBUSTIVEL).nullish(),
  respostas: z
    .array(z.object({ item: z.string().trim().min(1).max(100), valor: z.enum(['sim', 'nao']) }))
    .max(100)
    .default([]),
  observacoes: z.string().trim().max(2000).nullish(),
  fotos: z
    .array(
      fotoChecklistSchema.extend({
        posicao: z
          .string()
          .trim()
          .regex(/^[a-z0-9_]{1,50}$/),
      }),
    )
    .max(12)
    .default([]),
});
export type ChecklistEmprestimo = z.output<typeof checklistEmprestimoSchema>;

// --- respostas ---------------------------------------------------------------------------

const opcao = z.object({ id: z.uuid(), nome: z.string() });
const pessoa = opcao.nullable();

export const emprestimoRespostaSchema = z.object({
  id: z.uuid(),
  codigo: z.string(),
  criadoEm: z.date(),
  veiculo: z.object({ id: z.uuid(), placa: z.string(), modelo: z.string() }),
  filial: opcao,
  departamentoOrigem: opcao,
  filialDestino: opcao,
  departamentoDestino: opcao,
  solicitante: pessoa,
  condutor: opcao,
  dias: z.number().int(),
  motivo: z.string(),
  situacao: z.enum(EMPRESTIMO_SITUACOES),
  motivoRecusa: z.string().nullable(),
  problemaNovo: z.boolean(),
  saidaExecutor: pessoa,
  devolucaoExecutor: pessoa,
  devolucaoPrevistaEm: z.date().nullable(),
  acoesPermitidas: z.array(z.enum(ACOES_EMPRESTIMO)),
});
export type EmprestimoResposta = z.output<typeof emprestimoRespostaSchema>;

export const ladoChecklistSchema = z.object({
  feitoEm: z.date().nullable(),
  por: z.string().nullable(),
  /** Gestor responsável pelo lado (origem na saída, destino na devolução). */
  responsavel: z.string(),
  km: z.number().int().nullable(),
  nivelCombustivel: z.enum(NIVEIS_COMBUSTIVEL).nullable(),
  fotos: z.number().int(),
  problemas: z.array(z.string()),
  observacoes: z.string().nullable(),
  checklistId: z.uuid().nullable(),
});
export type LadoChecklistResposta = z.output<typeof ladoChecklistSchema>;

export const detalheRespostaSchema = emprestimoRespostaSchema.extend({
  saida: ladoChecklistSchema,
  devolucao: ladoChecklistSchema,
  diferenca: z
    .object({
      kmRodados: z.number().int(),
      combustivel: z.string(),
      problemasNovos: z.array(z.string()),
    })
    .nullable(),
  historico: z.array(z.object({ ocorridoEm: z.date(), texto: z.string() })),
});
export type DetalheResposta = z.output<typeof detalheRespostaSchema>;

export const veiculoDisponivelSchema = z.object({
  id: z.uuid(),
  placa: z.string(),
  modelo: z.string(),
  filial: opcao,
  departamento: opcao,
  bloqueado: z.boolean(),
});
export type VeiculoDisponivel = z.output<typeof veiculoDisponivelSchema>;

export const tarefaSchema = z.object({
  emprestimoId: z.uuid(),
  codigo: z.string(),
  etapa: z.enum(ETAPAS),
  veiculo: z.object({ id: z.uuid(), placa: z.string(), modelo: z.string(), kmAtual: z.number() }),
  departamentoOrigem: z.string(),
  departamentoDestino: z.string(),
  /** Quem designou (nome do gestor) ou null. */
  responsavel: z.string().nullable(),
  /** Hodômetro mínimo aceito. */
  kmMinimo: z.number().int(),
  fotosExigidas: z.array(
    z.object({ posicao: z.string(), rotulo: z.string(), instrucao: z.string() }),
  ),
  perguntas: z.array(z.object({ codigo: z.string(), rotulo: z.string() })),
});
export type Tarefa = z.output<typeof tarefaSchema>;
