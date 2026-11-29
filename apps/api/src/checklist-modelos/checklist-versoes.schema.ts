// F14: edição versionada do modelo de checklist pela gestão de frota. A leitura que o PWA e o
// agente usam continua em GET /checklist-modelos/vigente (src/checklists); aqui ficam a visão
// completa para editar (com o que está desligado), o histórico e a gravação de uma versão nova.
import { TIPOS_PERGUNTA_CHECKLIST } from '@frota/domain';
import { z } from 'zod';

export const MSG_CONFLITO = 'O checklist mudou desde que você abriu. Recarregue a página.';

const fotoMudancaSchema = z.object({ id: z.uuid(), ativo: z.boolean() });

const perguntaMudancaSchema = z.object({
  /** null ou ausente = pergunta nova (entra como Sim/Não no bloco de perguntas). */
  id: z.uuid().nullable().default(null),
  rotulo: z.string().max(200),
  ativo: z.boolean(),
  /** Campo ausente = fica como está (pergunta nova: não abre chamado, "Sim" é problema). */
  abreChamado: z.boolean().optional(),
  respostaProblema: z.enum(['sim', 'nao']).nullable().optional(),
  categoriaChamado: z.string().trim().min(1).max(60).nullable().optional(),
  ordem: z.number().int().min(0).max(10_000).optional(),
});

/** Só o que muda: foto ou pergunta fora da lista fica como está na versão base. */
export const novaVersaoSchema = z.object({
  versaoBase: z.number().int().min(1),
  fotos: z.array(fotoMudancaSchema).max(50).default([]),
  perguntas: z.array(perguntaMudancaSchema).max(300).default([]),
});
export type NovaVersao = z.output<typeof novaVersaoSchema>;
export type PerguntaMudanca = NovaVersao['perguntas'][number];

export const codigoModeloSchema = z
  .string()
  .regex(/^[a-z0-9][a-z0-9_-]{0,59}$/, 'Código do modelo inválido.');

export const fotoConfiguracaoSchema = z.object({
  id: z.uuid(),
  posicao: z.string(),
  rotulo: z.string(),
  instrucao: z.string(),
  obrigatoria: z.boolean(),
  ativo: z.boolean(),
  ordem: z.number().int(),
  /** A foto do painel não pode ser desligada (a IA lê o hodômetro dela). */
  travada: z.boolean(),
});
export type FotoConfiguracao = z.output<typeof fotoConfiguracaoSchema>;

export const perguntaConfiguracaoSchema = z.object({
  id: z.uuid(),
  codigo: z.string(),
  bloco: z.string(),
  rotulo: z.string(),
  tipo: z.enum(TIPOS_PERGUNTA_CHECKLIST),
  ativo: z.boolean(),
  abreChamado: z.boolean(),
  /** Só em `sim_nao`; em `ok_nok` o problema é sempre `nok`. */
  respostaProblema: z.enum(['sim', 'nao']).nullable(),
  categoriaChamado: z.string().nullable(),
  ordem: z.number().int(),
});
export type PerguntaConfiguracao = z.output<typeof perguntaConfiguracaoSchema>;

export const configuracaoModeloSchema = z.object({
  id: z.uuid(),
  codigo: z.string(),
  nome: z.string(),
  versao: z.number().int(),
  /** Quando esta versão foi gravada. */
  atualizadoEm: z.date(),
  /** `sub` do Logto, `seed` ou `servico`. */
  atualizadoPor: z.string().nullable(),
  atualizadoPorNome: z.string().nullable(),
  fotos: z.array(fotoConfiguracaoSchema),
  perguntas: z.array(perguntaConfiguracaoSchema),
});
export type ConfiguracaoModelo = z.output<typeof configuracaoModeloSchema>;

export const versaoModeloSchema = z.object({
  id: z.uuid(),
  versao: z.number().int(),
  ativo: z.boolean(),
  atualizadoEm: z.date(),
  atualizadoPor: z.string().nullable(),
  atualizadoPorNome: z.string().nullable(),
  /** Linhas do "O que muda nesta versão". */
  resumo: z.array(z.string()),
});
export type VersaoModelo = z.output<typeof versaoModeloSchema>;
