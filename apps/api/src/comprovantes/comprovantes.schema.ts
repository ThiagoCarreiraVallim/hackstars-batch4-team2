// Comprovante de abastecimento mandado pelo condutor (foto do cupom), para conferir com o
// Prime. Contrato: modelos.py → NovoComprovante / Comprovante. Entra pendente (R10).
import { ORIGENS, REVISAO_SITUACOES } from '@frota/domain';
import { z } from 'zod';
import { fotoBase64Schema } from '../armazenamento/evidencias.schema';
import { idMensagemSchema } from '../atendimentos/atendimentos.schema';
import { kmSchema } from '../km-registros/km-registros.schema';

export const criarComprovanteSchema = z.object({
  veiculoId: z.uuid(),
  condutorId: z.uuid(),
  observacao: z.string().trim().min(1).max(2000),
  litros: z.number().positive().max(2000).nullish(),
  valor: z.number().min(0).max(1_000_000).nullish(),
  km: kmSchema.nullish(),
  foto: fotoBase64Schema.nullish(),
  origem: z.enum(ORIGENS).default('web'),
  idMensagem: idMensagemSchema.optional(),
  atendimentoId: z.uuid().nullish(),
});
export type CriarComprovante = z.output<typeof criarComprovanteSchema>;

export const comprovanteRespostaSchema = z.object({
  id: z.uuid(),
  veiculoId: z.uuid(),
  condutorId: z.uuid(),
  abastecimentoId: z.uuid().nullable(),
  observacao: z.string(),
  litros: z.number().nullable(),
  valor: z.number().nullable(),
  km: z.number().int().nullable(),
  fotoSha256: z.string().nullable(),
  fotoMimetype: z.string().nullable(),
  origem: z.enum(ORIGENS),
  idMensagem: z.string().nullable(),
  atendimentoId: z.uuid().nullable(),
  registradoEm: z.date(),
  revisao: z.enum(REVISAO_SITUACOES),
});
export type ComprovanteResposta = z.output<typeof comprovanteRespostaSchema>;
