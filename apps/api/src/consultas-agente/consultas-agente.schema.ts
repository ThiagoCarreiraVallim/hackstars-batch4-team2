// Consultas que o agente de WhatsApp faz sobre um veículo (contrato: backend/http.py):
//   GET /veiculos/:id/abastecimentos?desde=  GET /veiculos/:id/revisoes  GET /multas
// Formatos de modelos.py: Abastecimento (data = ocorrido_em), Revisao e Multa.
import { ABASTECIMENTO_STATUS, COMBUSTIVEIS, MULTA_STATUS, ORIGENS } from '@frota/domain';
import { z } from 'zod';

const dia = z.iso.date({ message: 'Use AAAA-MM-DD' });

export const filtrosAbastecimentosVeiculoSchema = z.object({
  /** Dia inicial (inclusive), no fuso de Cuiabá. */
  desde: dia.optional(),
  /** Dia final (inclusive), no fuso de Cuiabá. */
  ate: dia.optional(),
  status: z.enum(ABASTECIMENTO_STATUS).optional(),
  limite: z.coerce.number().int().min(1).max(1000).default(500),
});
export type FiltrosAbastecimentosVeiculo = z.output<typeof filtrosAbastecimentosVeiculoSchema>;

export const abastecimentoRespostaSchema = z.object({
  id: z.uuid(),
  veiculoId: z.uuid(),
  condutorId: z.uuid().nullable(),
  /** Quando ocorreu (ocorrido_em). */
  data: z.date(),
  posto: z.string(),
  cidade: z.string().nullable(),
  litros: z.number(),
  valor: z.number(),
  km: z.number().int().nullable(),
  combustivel: z.enum(COMBUSTIVEIS),
  status: z.enum(ABASTECIMENTO_STATUS),
  motivoRecusa: z.string().nullable(),
  codigoBloqueio: z.string().nullable(),
  mensagemPrime: z.string().nullable(),
  cartaoFinal: z.string().nullable(),
  origem: z.enum(ORIGENS),
});
export type AbastecimentoResposta = z.output<typeof abastecimentoRespostaSchema>;

export const filtrosRevisoesVeiculoSchema = z.object({
  /** true = só as ainda não realizadas. */
  pendentes: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
});
export type FiltrosRevisoesVeiculo = z.output<typeof filtrosRevisoesVeiculoSchema>;

export const revisaoRespostaSchema = z.object({
  id: z.uuid(),
  veiculoId: z.uuid(),
  descricao: z.string(),
  kmPrevisto: z.number().int().nullable(),
  /** AAAA-MM-DD */
  dataPrevista: z.string().nullable(),
  realizada: z.boolean(),
});
export type RevisaoResposta = z.output<typeof revisaoRespostaSchema>;

export const filtrosMultasSchema = z.object({
  veiculoId: z.uuid().optional(),
  condutorId: z.uuid().optional(),
  status: z.enum(MULTA_STATUS).optional(),
  limite: z.coerce.number().int().min(1).max(1000).default(500),
  offset: z.coerce.number().int().min(0).default(0),
});
export type FiltrosMultas = z.output<typeof filtrosMultasSchema>;

export const multaRespostaSchema = z.object({
  id: z.uuid(),
  veiculoId: z.uuid(),
  condutorId: z.uuid().nullable(),
  dataInfracao: z.date(),
  codigoInfracao: z.string().nullable(),
  ait: z.string().nullable(),
  local: z.string().nullable(),
  descricao: z.string(),
  valor: z.number(),
  /** AAAA-MM-DD */
  prazoRecurso: z.string().nullable(),
  prazoIndicacao: z.string().nullable(),
  status: z.enum(MULTA_STATUS),
});
export type MultaResposta = z.output<typeof multaRespostaSchema>;
