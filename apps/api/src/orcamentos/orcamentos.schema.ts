// Orçamento da frota: unidade (filial) × área (centro de custo) × categoria × mês, previsto e
// realizado, por origem (cartão Prime, financeiro local, locadora).
import { ORCAMENTO_CATEGORIAS, ORCAMENTO_ORIGENS } from '@frota/domain';
import { z } from 'zod';
import { mesSchema } from '../comum/consulta';

export const AGRUPAMENTOS = ['area', 'categoria', 'area_categoria', 'mes', 'origem'] as const;

export const filtrosOrcamentoSchema = z.object({
  /** Ano (padrão: o do mês atual). */
  ano: z.coerce.number().int().min(2020).max(2100).optional(),
  /** Só a partir deste mês (AAAA-MM). Com `ateMes` igual, um mês só. */
  deMes: mesSchema.optional(),
  /** Só até este mês (AAAA-MM), para o acumulado do ano. */
  ateMes: mesSchema.optional(),
  empresaId: z.uuid().optional(),
  filialId: z.uuid().optional(),
  centroCustoId: z.uuid().optional(),
  categoria: z.enum(ORCAMENTO_CATEGORIAS).optional(),
  origem: z.enum(ORCAMENTO_ORIGENS).optional(),
});
export type FiltrosOrcamento = z.output<typeof filtrosOrcamentoSchema>;

export const resumoOrcamentoSchema = filtrosOrcamentoSchema.extend({
  agrupar: z.enum(AGRUPAMENTOS).default('area'),
});
export type ResumoOrcamento = z.output<typeof resumoOrcamentoSchema>;

const valor = z.number().nonnegative().max(100_000_000);

export const salvarOrcamentoSchema = z.object({
  filialId: z.uuid(),
  centroCustoId: z.uuid(),
  categoria: z.enum(ORCAMENTO_CATEGORIAS),
  origem: z.enum(ORCAMENTO_ORIGENS),
  competencia: mesSchema,
  previsto: valor,
  realizado: valor.nullable().optional(),
});
export type SalvarOrcamento = z.output<typeof salvarOrcamentoSchema>;

export const atualizarOrcamentoSchema = z
  .object({ previsto: valor, realizado: valor.nullable() })
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Informe previsto ou realizado.');
export type AtualizarOrcamento = z.output<typeof atualizarOrcamentoSchema>;

export const linhaOrcamentoSchema = z.object({
  id: z.uuid(),
  empresaId: z.uuid().nullable(),
  filialId: z.uuid(),
  filial: z.string(),
  centroCustoId: z.uuid(),
  area: z.string(),
  categoria: z.enum(ORCAMENTO_CATEGORIAS),
  origem: z.enum(ORCAMENTO_ORIGENS),
  competencia: z.string().describe('AAAA-MM'),
  previsto: z.number(),
  realizado: z.number().nullable(),
  importacaoId: z.uuid().nullable(),
  simulado: z.boolean(),
});
export type LinhaOrcamentoResposta = z.output<typeof linhaOrcamentoSchema>;
