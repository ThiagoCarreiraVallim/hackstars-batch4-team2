// Quem fala com o agente de WhatsApp (#100): usuário do sistema (gestor de departamento,
// gestor de frota, diretoria), condutor, os dois ou desconhecido. Só o token de serviço do agente usa.
// Contrato do agente: apps/agent/agent/backend/modelos.py → IdentidadeAgente.
import { PAPEIS } from '@frota/domain';
import { z } from 'zod';
import { telefoneE164Schema } from '../pessoas/pessoas.schema';

export const consultaIdentidadeSchema = z.object({
  /** Número do WhatsApp (só dígitos, com ou sem o nono dígito). */
  telefone: telefoneE164Schema,
});
export type ConsultaIdentidade = z.output<typeof consultaIdentidadeSchema>;

export const TIPOS_IDENTIDADE = ['usuario', 'condutor', 'desconhecido'] as const;

export const identidadeSchema = z.object({
  /** `usuario` = conta ativa no sistema (pode ter `condutorId` também). */
  tipo: z.enum(TIPOS_IDENTIDADE),
  usuarioId: z.uuid().nullable(),
  condutorId: z.uuid().nullable(),
  /** Papéis do Logto (do usuário) ou o papel do cadastro (só condutor). */
  papeis: z.array(z.enum(PAPEIS)),
  /** Primeiro nome, para o agente cumprimentar. */
  nomeCurto: z.string().nullable(),
  /** O usuário respondeu SIM ao termo do agente (LGPD). Condutor: sempre false. */
  consentimento: z.boolean(),
});
export type Identidade = z.output<typeof identidadeSchema>;

export const consentimentoSchema = z.object({
  usuarioId: z.uuid(),
  /** true = SIM (ativa); false = SAIR (revoga). */
  aceito: z.boolean(),
});
export type Consentimento = z.output<typeof consentimentoSchema>;

export const consentimentoRespostaSchema = z.object({
  usuarioId: z.uuid(),
  consentimento: z.boolean(),
  consentimentoEm: z.date().nullable(),
});
export type ConsentimentoResposta = z.output<typeof consentimentoRespostaSchema>;

/** Nome de ferramenta do agente (ex.: `gastos_mes`); nunca o texto da pergunta. */
const ferramenta = z.string().regex(/^[\w.:-]{1,80}$/, 'Nome de ferramenta inválido.');

export const perguntaSchema = z.object({
  usuarioId: z.uuid(),
  /** Tamanho da pergunta em caracteres (o texto não vem nem é gravado). */
  tamanho: z.number().int().min(0).max(100_000),
  ferramentas: z.array(ferramenta).max(50).default([]),
  canal: z.enum(['whatsapp', 'web']).default('whatsapp'),
});
export type Pergunta = z.output<typeof perguntaSchema>;
