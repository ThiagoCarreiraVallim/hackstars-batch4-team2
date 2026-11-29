// DTOs do login por celular (#56). Entrada em snake_case (o ZodPipe converte).
import { somenteDigitos } from '@frota/domain';
import { z } from 'zod';

export const identificarSchema = z.object({
  celular: z
    .string()
    .transform((v) => somenteDigitos(v))
    .pipe(z.string().min(10, 'Digite o celular com DDD.').max(13, 'Celular inválido.')),
});
export type Identificar = z.output<typeof identificarSchema>;

export const SITUACOES_IDENTIFICAR = [
  'ok',
  'nao_cadastrado',
  'inativo',
  'sem_acesso',
  'bloqueado',
] as const;
export type SituacaoIdentificar = (typeof SITUACOES_IDENTIFICAR)[number];

export const listarAcessosSchema = z.object({
  filialId: z.uuid().optional(),
  busca: z.string().trim().max(80).optional(),
  limite: z.coerce.number().int().min(1).max(200).default(50),
  offset: z.coerce.number().int().min(0).default(0),
  /** `?revelar=1`: telefones sem máscara, só com `dados_pessoais:ler` (auditado). */
  revelar: z
    .enum(['0', '1'])
    .optional()
    .transform((v) => v === '1'),
});
export type ListarAcessos = z.output<typeof listarAcessosSchema>;

export const SITUACOES_ACESSO = [
  'ativo',
  'aguardando_nova_senha',
  'bloqueado',
  'sem_acesso',
] as const;
export type SituacaoAcesso = (typeof SITUACOES_ACESSO)[number];

export const trocarSenhaSchema = z.object({
  novaSenha: z.string().min(1, 'Digite a senha nova.').max(200),
  senhaAtual: z.string().min(1).max(200).optional(),
});
export type TrocarSenha = z.output<typeof trocarSenhaSchema>;

/** Webhook do Logto: só os campos usados; o resto é ignorado (R7). */
export const eventoLogtoSchema = z.object({
  event: z.string().min(1),
  userId: z.string().min(1).optional(),
  /** Identifier.Lockout: tipo e valor do identificador bloqueado. */
  type: z.string().optional(),
  value: z.string().optional(),
});
export type EventoLogto = z.output<typeof eventoLogtoSchema>;
