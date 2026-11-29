// Chamados abertos pelo condutor (WhatsApp, formulário ou web). Contrato: modelos.py → Chamado.
import { CHAMADO_STATUS, PRIORIDADES } from '@frota/domain';
import { z } from 'zod';
import { fotoBase64Schema } from '../armazenamento/evidencias.schema';
import { idMensagemSchema } from '../atendimentos/atendimentos.schema';

/** Canais de chamado (mesmos de chamadoSchema em @frota/domain). */
export const CANAIS_CHAMADO = ['whatsapp', 'formulario', 'web'] as const;

export const criarChamadoSchema = z.object({
  veiculoId: z.uuid().nullish(),
  /** condutores.id de quem abriu (ou nome, no formulário sem login). */
  abertoPor: z.string().trim().min(1).max(200),
  categoria: z.string().trim().min(1).max(100),
  prioridade: z.enum(PRIORIDADES).default('media'),
  descricao: z.string().trim().min(1).max(4000),
  /** Obrigatória quando origem = whatsapp (regra em ChamadosService.abrir). */
  foto: fotoBase64Schema.nullish(),
  /** Vira o `canal` do chamado. */
  origem: z.enum(CANAIS_CHAMADO).default('web'),
  idMensagem: idMensagemSchema.optional(),
  atendimentoId: z.uuid().nullish(),
});
export type CriarChamado = z.output<typeof criarChamadoSchema>;

export const filtrosChamadosSchema = z.object({
  veiculoId: z.uuid().optional(),
  abertoPor: z.string().trim().min(1).max(200).optional(),
  status: z.enum(CHAMADO_STATUS).optional(),
  atendimentoId: z.uuid().optional(),
  limite: z.coerce.number().int().min(1).max(500).default(100),
  offset: z.coerce.number().int().min(0).default(0),
});
export type FiltrosChamados = z.output<typeof filtrosChamadosSchema>;

export const chamadoRespostaSchema = z.object({
  id: z.uuid(),
  veiculoId: z.uuid().nullable(),
  abertoPor: z.string(),
  canal: z.string(),
  categoria: z.string(),
  prioridade: z.enum(PRIORIDADES),
  status: z.enum(CHAMADO_STATUS),
  slaHoras: z.number().int(),
  responsavel: z.string().nullable(),
  descricao: z.string(),
  abertoEm: z.date(),
  resolvidoEm: z.date().nullable(),
  idMensagem: z.string().nullable(),
  atendimentoId: z.uuid().nullable(),
  temFoto: z.boolean(),
  fotoSha256: z.string().nullable(),
  simulado: z.boolean(),
});
export type ChamadoResposta = z.output<typeof chamadoRespostaSchema>;
