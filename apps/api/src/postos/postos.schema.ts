// DTOs dos postos da rede do Prime e dos preços informados por eles ("Preços da Rede").
// Posto é empresa: CNPJ, endereço e telefone saem como vieram (não é dado pessoal).
import { ORIGENS_DADO, PRODUTOS_POSTO, postoSchema } from '@frota/domain';
import { z } from 'zod';
import { paginacao } from '../comum/consulta';

export const filtrosPostosSchema = z.object({
  /** Trecho do nome da cidade (sem diferença de caixa). */
  cidade: z.string().trim().min(1).max(80).optional(),
  /** Trecho do nome, razão social ou CNPJ. */
  busca: z.string().trim().min(1).max(80).optional(),
  /** Só postos com preço para este produto (e ordena pelo mais barato). */
  produto: z.enum(PRODUTOS_POSTO).optional(),
  ...paginacao,
});
export type FiltrosPostos = z.output<typeof filtrosPostosSchema>;

export const precoAtualSchema = z.object({
  produto: z.enum(PRODUTOS_POSTO),
  preco: z.number(),
  /** Quando o posto informou o preço ao Prime. */
  atualizadoEm: z.date(),
});
export type PrecoAtual = z.output<typeof precoAtualSchema>;

export const postoRespostaSchema = postoSchema.extend({
  situacaoRede: z.string().nullable(),
  /** Último preço de cada produto. */
  precos: z.array(precoAtualSchema),
  /** Transações nossas neste posto (total no histórico). */
  abastecimentos: z.number().int(),
  origemDado: z.enum(ORIGENS_DADO),
  simulado: z.boolean(),
});
export type PostoResposta = z.output<typeof postoRespostaSchema>;
