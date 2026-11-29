// Parte B do checklist: "peguei" (saída) e "devolvi" (retorno), e a posse do veículo.
// Contrato do agente: modelos.py → NovaUtilizacao / Utilizacao.
import { NIVEIS_COMBUSTIVEL, ORIGENS, UTILIZACAO_TIPOS } from '@frota/domain';
import { z } from 'zod';
import { idMensagemSchema } from '../atendimentos/atendimentos.schema';
import { kmSchema } from '../km-registros/km-registros.schema';

const texto = z.string().trim().min(1).max(500);

export const criarUtilizacaoSchema = z.object({
  veiculoId: z.uuid(),
  condutorId: z.uuid(),
  tipo: z.enum(UTILIZACAO_TIPOS),
  km: kmSchema,
  combustivel: z.enum(NIVEIS_COMBUSTIVEL),
  /** Obrigatório na saída. */
  itinerario: texto.nullish(),
  /** Obrigatório na saída. */
  finalidade: texto.nullish(),
  passageiros: z.number().int().min(0).max(8).nullish(),
  /** Retorno: condutor declara que devolveu conforme a vistoria. */
  declaracaoDevolucao: z.boolean().default(false),
  latitude: z.number().min(-90).max(90).nullish(),
  longitude: z.number().min(-180).max(180).nullish(),
  origem: z.enum(ORIGENS).default('web'),
  idMensagem: idMensagemSchema.optional(),
  atendimentoId: z.uuid().nullish(),
});
export type CriarUtilizacao = z.output<typeof criarUtilizacaoSchema>;

export const filtrosUtilizacoesSchema = z.object({
  veiculoId: z.uuid().optional(),
  condutorId: z.uuid().optional(),
  tipo: z.enum(UTILIZACAO_TIPOS).optional(),
  desde: z.coerce.date().optional(),
  limite: z.coerce.number().int().min(1).max(500).default(100),
  offset: z.coerce.number().int().min(0).default(0),
});
export type FiltrosUtilizacoes = z.output<typeof filtrosUtilizacoesSchema>;

export const utilizacaoRespostaSchema = z.object({
  id: z.uuid(),
  veiculoId: z.uuid(),
  condutorId: z.uuid(),
  tipo: z.enum(UTILIZACAO_TIPOS),
  /** Retorno: a saída correspondente. */
  saidaId: z.uuid().nullable(),
  km: z.number().int(),
  combustivel: z.enum(NIVEIS_COMBUSTIVEL),
  itinerario: z.string().nullable(),
  finalidade: z.string().nullable(),
  passageiros: z.number().int().nullable(),
  declaracaoDevolucao: z.boolean(),
  latitude: z.number().nullable(),
  longitude: z.number().nullable(),
  origem: z.enum(ORIGENS),
  idMensagem: z.string().nullable(),
  atendimentoId: z.uuid().nullable(),
  registradoEm: z.date(),
});
export type UtilizacaoResposta = z.output<typeof utilizacaoRespostaSchema>;

export const posseRespostaSchema = z.object({
  id: z.uuid(),
  veiculoId: z.uuid(),
  condutorId: z.uuid(),
  inicio: z.date(),
  fim: z.date().nullable(),
  kmInicio: z.number().int().nullable(),
  kmFim: z.number().int().nullable(),
});
export type PosseResposta = z.output<typeof posseRespostaSchema>;

/** GET /posses: a posse com o nome de quem estava com o veículo (para a tela). */
export const posseListadaSchema = posseRespostaSchema.extend({ condutorNome: z.string() });
export type PosseListada = z.output<typeof posseListadaSchema>;

/** Resultado do "peguei"/"devolvi": a utilização e a posse depois dela. */
export const utilizacaoRegistradaSchema = utilizacaoRespostaSchema.extend({
  posse: posseRespostaSchema.nullable(),
});
export type UtilizacaoRegistrada = z.output<typeof utilizacaoRegistradaSchema>;

export const passagemSchema = z.object({
  veiculoId: z.uuid(),
  /** Quem recebe o veículo. */
  paraCondutorId: z.uuid(),
  km: kmSchema.nullish(),
  /** true = vira também o condutor fixo do veículo (veiculos.condutor_id). */
  fixo: z.boolean().default(false),
});
export type Passagem = z.output<typeof passagemSchema>;

export const passagemRespostaSchema = z.object({
  encerrada: posseRespostaSchema.nullable(),
  aberta: posseRespostaSchema,
  motivo: z.string(),
});
export type PassagemResposta = z.output<typeof passagemRespostaSchema>;

export const filtrosPossesSchema = z.object({
  veiculoId: z.uuid().optional(),
  condutorId: z.uuid().optional(),
  /** true = só as abertas (sem fim). */
  abertas: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  limite: z.coerce.number().int().min(1).max(500).default(100),
});
export type FiltrosPosses = z.output<typeof filtrosPossesSchema>;
