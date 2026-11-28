// Km do hodômetro informado pelo condutor (texto ou foto do painel). Contrato: modelos.py →
// NovoRegistroKm / RegistroKm. Entra `pendente` de revisão (R10); o km_atual só sobe.
import { ORIGENS, REVISAO_SITUACOES } from '@frota/domain';
import { z } from 'zod';
import { fotoBase64Schema } from '../armazenamento/evidencias.schema';
import { idMensagemSchema } from '../atendimentos/atendimentos.schema';

export const KM_MAXIMO = 3_000_000;
export const kmSchema = z.number().int().min(0).max(KM_MAXIMO);

export const criarRegistroKmSchema = z.object({
  veiculoId: z.uuid(),
  condutorId: z.uuid(),
  km: kmSchema,
  fonte: z.enum(['texto', 'foto', 'manual']).default('texto'),
  foto: fotoBase64Schema.nullish(),
  origem: z.enum(ORIGENS).default('web'),
  idMensagem: idMensagemSchema.optional(),
  atendimentoId: z.uuid().nullish(),
});
export type CriarRegistroKm = z.output<typeof criarRegistroKmSchema>;

export const registroKmRespostaSchema = z.object({
  id: z.uuid(),
  veiculoId: z.uuid(),
  condutorId: z.uuid().nullable(),
  km: z.number().int(),
  fonte: z.string(),
  fotoSha256: z.string().nullable(),
  origem: z.enum(ORIGENS),
  idMensagem: z.string().nullable(),
  atendimentoId: z.uuid().nullable(),
  registradoEm: z.date(),
  revisao: z.enum(REVISAO_SITUACOES),
});
export type RegistroKmResposta = z.output<typeof registroKmRespostaSchema>;
