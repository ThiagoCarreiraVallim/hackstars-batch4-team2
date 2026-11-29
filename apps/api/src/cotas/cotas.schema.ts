// DTOs da cota pessoal de combustível (litros/mês). A resposta não leva nome, CPF nem telefone.
import { z } from 'zod';

const mes = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use o formato AAAA-MM.');

export const consultaCotaSchema = z.object({
  /** Mês em Cuiabá (padrão: o atual). */
  mes: mes.optional(),
});
export type ConsultaCota = z.output<typeof consultaCotaSchema>;

export const atualizarCotaSchema = z.object({
  /** Litros por mês; null tira a cota pessoal. */
  cotaLitrosMes: z
    .number()
    .positive('A cota deve ser maior que zero.')
    .max(5000, 'A cota deve ser no máximo 5000 L.')
    .nullable(),
});
export type AtualizarCota = z.output<typeof atualizarCotaSchema>;

export const cotaRespostaSchema = z.object({
  pessoaId: z.uuid(),
  mes,
  cotaLitrosMes: z.number().nullable(),
  consumidoLitros: z.number(),
  restanteLitros: z.number().nullable(),
  percentualUsado: z.number().nullable(),
  situacao: z.enum(['sem_cota', 'ok', 'atencao', 'esgotada']),
  /** Abastecimentos aprovados da pessoa no mês. */
  abastecimentos: z.number().int(),
});
export type CotaResposta = z.output<typeof cotaRespostaSchema>;
