// DTOs da gestão de usuários (zod, R7). Os usuários vivem no Logto; os papéis são os de
// @frota/domain (= ROLES de @frota/auth). No JSON os campos chegam e saem em snake_case.
import { PAPEIS } from '@frota/domain';
import { z } from 'zod';
import { telefoneE164Schema } from '../pessoas/pessoas.schema';

/** WhatsApp do agente (#100): E.164, único entre usuários ativos. */
const telefone = telefoneE164Schema;

const papeis = z.array(z.enum(PAPEIS)).max(PAPEIS.length);
const senha = z.string().min(8, 'A senha precisa de 8+ caracteres').max(128);
const nome = z.string().trim().min(1).max(100);

/** id do Logto (ex.: `a1b2c3d4e5f6`). */
export const idUsuarioSchema = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/, 'id de usuário inválido.');

export const filtrosUsuariosSchema = z.object({
  /** Trecho do username, nome, e-mail ou telefone. */
  busca: z.string().trim().max(100).optional(),
  pagina: z.coerce.number().int().min(1).default(1),
  porPagina: z.coerce.number().int().min(1).max(100).default(20),
});
export type FiltrosUsuarios = z.output<typeof filtrosUsuariosSchema>;

export const criarUsuarioSchema = z.object({
  username: z
    .string()
    .regex(/^[A-Za-z_]\w*$/, 'Use letras, números e _; não comece com número')
    .max(60),
  nome,
  email: z.email().optional(),
  telefone: telefone.optional(),
  senha,
  papeis: papeis.default([]),
});
export type CriarUsuario = z.output<typeof criarUsuarioSchema>;

export const atualizarUsuarioSchema = z
  .object({
    nome,
    /** null remove o e-mail. */
    email: z.email().nullable(),
    /** null remove o WhatsApp do agente. */
    telefone: telefone.nullable(),
    senha,
    suspenso: z.boolean(),
    /** Lista completa: o usuário fica com exatamente estes papéis. */
    papeis,
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Informe ao menos um campo.');
export type AtualizarUsuario = z.output<typeof atualizarUsuarioSchema>;

export const usuarioGeridoSchema = z.object({
  /** id do Logto (`sub`). */
  id: z.string(),
  username: z.string().nullable(),
  nome: z.string().nullable(),
  email: z.string().nullable(),
  /** WhatsApp do agente, sempre mascarado (`(66) •••••-0001`). */
  telefone: z.string().nullable(),
  suspenso: z.boolean(),
  papeis: z.array(z.enum(PAPEIS)),
  ultimoAcessoEm: z.date().nullable(),
  criadoEm: z.date().nullable(),
});
export type UsuarioGerido = z.output<typeof usuarioGeridoSchema>;

export const listaUsuariosSchema = z.object({
  itens: z.array(usuarioGeridoSchema),
  total: z.number().int(),
});
export type ListaUsuarios = z.output<typeof listaUsuariosSchema>;
