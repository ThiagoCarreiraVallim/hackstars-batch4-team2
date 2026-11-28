// OS do atendimento (F08): o agente abre em silêncio na 1ª mensagem da conversa e vai
// atualizando situação, prioridade e resumo. Contrato: modelos.py → Atendimento.
import { ATENDIMENTO_SITUACOES, ORIGENS, PRIORIDADES } from '@frota/domain';
import { z } from 'zod';

export const idMensagemSchema = z.string().trim().min(1).max(200);
const textoCurto = z.string().trim().min(1).max(200);

export const criarAtendimentoSchema = z.object({
  /** condutores.id de quem está falando. */
  pessoaId: z.uuid(),
  veiculoId: z.uuid().nullish(),
  canal: z.enum(ORIGENS).default('whatsapp'),
  assunto: textoCurto.nullish(),
  categoria: textoCurto.nullish(),
  prioridade: z.enum(PRIORIDADES).default('media'),
  /** Chave de idempotência (header Idempotency-Key). */
  idMensagem: idMensagemSchema,
});
export type CriarAtendimento = z.output<typeof criarAtendimentoSchema>;

/** PATCH: só o que veio. Corpo vazio não muda nada (o agente pode mandar sem campos). */
export const atualizarAtendimentoSchema = z.object({
  situacao: z.enum(ATENDIMENTO_SITUACOES).optional(),
  prioridade: z.enum(PRIORIDADES).optional(),
  assunto: textoCurto.nullish(),
  categoria: textoCurto.nullish(),
  resumo: z.string().trim().min(1).max(4000).nullish(),
  veiculoId: z.uuid().nullish(),
  responsavel: textoCurto.nullish(),
});
export type AtualizarAtendimento = z.output<typeof atualizarAtendimentoSchema>;

export const filtrosAtendimentosSchema = z.object({
  situacao: z.enum(ATENDIMENTO_SITUACOES).optional(),
  pessoaId: z.uuid().optional(),
  veiculoId: z.uuid().optional(),
  canal: z.enum(ORIGENS).optional(),
  /** Aberto a partir de (ISO). */
  desde: z.coerce.date().optional(),
  /** Aberto antes de (ISO). */
  ate: z.coerce.date().optional(),
  limite: z.coerce.number().int().min(1).max(500).default(100),
  offset: z.coerce.number().int().min(0).default(0),
});
export type FiltrosAtendimentos = z.output<typeof filtrosAtendimentosSchema>;

export const atendimentoRespostaSchema = z.object({
  id: z.uuid(),
  /** OS-AAAAMMDD-NNNN (gerarCodigoOs). */
  codigo: z.string(),
  pessoaId: z.uuid(),
  pessoaNome: z.string().nullable(),
  veiculoId: z.uuid().nullable(),
  veiculoPlaca: z.string().nullable(),
  canal: z.enum(ORIGENS),
  situacao: z.enum(ATENDIMENTO_SITUACOES),
  assunto: z.string().nullable(),
  categoria: z.string().nullable(),
  prioridade: z.enum(PRIORIDADES),
  resumo: z.string().nullable(),
  responsavel: z.string().nullable(),
  idMensagem: z.string().nullable(),
  abertoEm: z.date(),
  atualizadoEm: z.date(),
  encerradoEm: z.date().nullable(),
  simulado: z.boolean(),
});
export type AtendimentoResposta = z.output<typeof atendimentoRespostaSchema>;

const vinculado = z.object({ id: z.uuid(), em: z.date(), descricao: z.string() });
export type Vinculado = z.output<typeof vinculado>;

/** Detalhe para a gestão: o que o agente gravou dentro desta OS. */
export const atendimentoDetalheSchema = atendimentoRespostaSchema.extend({
  vinculados: z.object({
    chamados: z.array(vinculado),
    checklists: z.array(vinculado),
    utilizacoes: z.array(vinculado),
    registrosKm: z.array(vinculado),
    comprovantes: z.array(vinculado),
  }),
});
export type AtendimentoDetalhe = z.output<typeof atendimentoDetalheSchema>;
export type Vinculados = AtendimentoDetalhe['vinculados'];
