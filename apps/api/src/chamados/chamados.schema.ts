// Chamados abertos pelo condutor (WhatsApp, formulário ou web). Contrato: modelos.py → Chamado
// e C5 (evidências, protocolo, etapas, responsável).
import {
  CHAMADO_STATUS,
  ETAPAS_CHAMADO,
  ETAPAS_KANBAN,
  EVIDENCIA_TIPOS,
  PRIORIDADES,
  RESPONSAVEIS_CHAMADO,
} from '@frota/domain';
import { z } from 'zod';
import {
  MIMETYPES_EVIDENCIA,
  TAMANHO_MAXIMO_EVIDENCIA,
  fotoBase64Schema,
  sha256Schema,
} from '../armazenamento/evidencias.schema';
import { idMensagemSchema } from '../atendimentos/atendimentos.schema';

/** Canais de chamado (mesmos de chamadoSchema em @frota/domain). */
export const CANAIS_CHAMADO = ['whatsapp', 'formulario', 'web'] as const;

/** C5: no máximo 5 arquivos por chamado (contando a `foto` antiga). */
export const MAXIMO_EVIDENCIAS_CHAMADO = 5;

/** Os da evidência de checklist + vídeo (o chamado aceita vídeo curto do problema). */
export const MIMETYPES_EVIDENCIA_CHAMADO = [
  ...MIMETYPES_EVIDENCIA,
  'video/mp4',
  'video/quicktime',
  'video/webm',
] as const;

export const evidenciaChamadoSchema = z.object({
  tipo: z.enum(EVIDENCIA_TIPOS),
  /** Conteúdo em base64 (aceita o prefixo data:...;base64,). */
  base64: z
    .string()
    .min(1)
    .max(Math.ceil((TAMANHO_MAXIMO_EVIDENCIA * 4) / 3) + 100, 'Arquivo acima de 10 MB'),
  mimetype: z.enum(MIMETYPES_EVIDENCIA_CHAMADO),
  /** R5: SHA-256 do arquivo original, conferido pela API. */
  sha256: sha256Schema,
  nome: z.string().trim().min(1).max(120),
});
export type EvidenciaChamadoEnviada = z.output<typeof evidenciaChamadoSchema>;

export const criarChamadoSchema = z.object({
  veiculoId: z.uuid().nullish(),
  /** condutores.id de quem abriu (ou nome, no formulário sem login). */
  abertoPor: z.string().trim().min(1).max(200),
  categoria: z.string().trim().min(1).max(100),
  /** Sobreposta pela prioridade da categoria do C5. */
  prioridade: z.enum(PRIORIDADES).default('media'),
  descricao: z.string().trim().min(1).max(4000),
  /** Compatibilidade (agente): vira uma evidência `foto`. */
  foto: fotoBase64Schema.nullish(),
  evidencias: z
    .array(evidenciaChamadoSchema)
    .max(MAXIMO_EVIDENCIAS_CHAMADO, 'Envie no máximo 5 evidências.')
    .default([]),
  /** Vira o `canal` do chamado. */
  origem: z.enum(CANAIS_CHAMADO).default('web'),
  idMensagem: idMensagemSchema.optional(),
  atendimentoId: z.uuid().nullish(),
});
export type CriarChamado = z.output<typeof criarChamadoSchema>;

const booleanoQuery = z.enum(['true', 'false']).transform((v) => v === 'true');

export const filtrosChamadosSchema = z.object({
  veiculoId: z.uuid().optional(),
  abertoPor: z.string().trim().min(1).max(200).optional(),
  status: z.enum(CHAMADO_STATUS).optional(),
  etapa: z.enum(ETAPAS_CHAMADO).optional(),
  atrasado: booleanoQuery.optional(),
  responsavel: z.string().trim().min(1).max(100).optional(),
  filialId: z.uuid().optional(),
  departamentoId: z.uuid().optional(),
  /** Abertos desde (ou resolvidos desde, com `etapa=resolvido`). */
  desde: z.coerce.date().optional(),
  atendimentoId: z.uuid().optional(),
  limite: z.coerce.number().int().min(1).max(500).default(100),
  offset: z.coerce.number().int().min(0).default(0),
});
export type FiltrosChamados = z.output<typeof filtrosChamadosSchema>;

export const atualizarChamadoSchema = z
  .object({
    /** Etapa do C5 (não o status do banco). */
    status: z.enum(ETAPAS_KANBAN).optional(),
    responsavel: z.enum(RESPONSAVEIS_CHAMADO).optional(),
    observacao: z.string().trim().min(1).max(500).optional(),
  })
  .refine((d) => d.status || d.responsavel || d.observacao, {
    message: 'Informe status, responsavel ou observacao.',
  });
export type AtualizarChamado = z.output<typeof atualizarChamadoSchema>;

export const categoriaRespostaSchema = z.object({
  id: z.uuid(),
  nome: z.string(),
  prazoDias: z.number().int(),
  prioridade: z.enum(PRIORIDADES),
  evidenciaObrigatoria: z.boolean(),
});
export type CategoriaResposta = z.output<typeof categoriaRespostaSchema>;

export const evidenciaRespostaSchema = z.object({
  id: z.uuid(),
  tipo: z.enum(EVIDENCIA_TIPOS),
  nome: z.string(),
  sha256: z.string(),
  mimetype: z.string(),
  tamanhoBytes: z.number().int(),
  criadoEm: z.date(),
});
export type EvidenciaResposta = z.output<typeof evidenciaRespostaSchema>;

export const historicoRespostaSchema = z.object({
  em: z.date(),
  atorNome: z.string().nullable(),
  deEtapa: z.enum(ETAPAS_CHAMADO).nullable(),
  paraEtapa: z.enum(ETAPAS_CHAMADO).nullable(),
  responsavel: z.string().nullable(),
  texto: z.string(),
});
export type HistoricoResposta = z.output<typeof historicoRespostaSchema>;

export const chamadoRespostaSchema = z.object({
  id: z.uuid(),
  veiculoId: z.uuid().nullable(),
  abertoPor: z.string(),
  canal: z.string(),
  categoria: z.string(),
  prioridade: z.enum(PRIORIDADES),
  /** Valor do banco (o agente valida com chamado_status); a etapa do C5 vem em `etapa`. */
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
  protocolo: z.string(),
  etapa: z.enum(ETAPAS_CHAMADO),
  categoriaId: z.uuid().nullable(),
  categoriaNome: z.string().nullable(),
  prazoDias: z.number().int(),
  prazoEm: z.date(),
  emTratamentoEm: z.date().nullable(),
  atrasado: z.boolean(),
  autor: z.object({ pessoaId: z.uuid(), nome: z.string() }).nullable(),
  placa: z.string().nullable(),
  filialId: z.uuid().nullable(),
  departamentoId: z.uuid().nullable(),
  evidencias: z.array(evidenciaRespostaSchema),
  historico: z.array(historicoRespostaSchema),
});
export type ChamadoResposta = z.output<typeof chamadoRespostaSchema>;
