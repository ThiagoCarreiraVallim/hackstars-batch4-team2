// C4: setores dos gestores de filial (`usuario_departamentos`) e o escopo da sessão
// (GET /me/escopo, opções do FiltroBar). JSON em snake_case.
import { z } from 'zod';

export const filtrosGestoresSchema = z.object({
  filialId: z.uuid().optional(),
});
export type FiltrosGestores = z.output<typeof filtrosGestoresSchema>;

/** `sub` do Logto (o mesmo das rotas /usuarios/:id da gestão de usuários). */
export const logtoIdSchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9_-]{1,128}$/, 'id do usuário inválido.');

/** A quantidade (1 a 20) é conferida no service para responder 422. */
export const definirSetoresSchema = z.object({
  departamentoIds: z
    .array(z.uuid({ message: 'departamento_ids deve ter UUIDs.' }))
    .max(100)
    .transform((ids) => [...new Set(ids)]),
});
export type DefinirSetores = z.output<typeof definirSetoresSchema>;

export const MIN_SETORES = 1;
export const MAX_SETORES = 20;

// --- respostas -------------------------------------------------------------------------

export const setorSchema = z.object({ id: z.uuid(), nome: z.string(), ativo: z.boolean() });
export type Setor = z.output<typeof setorSchema>;

const opcaoSchema = z.object({ id: z.uuid(), nome: z.string() });
export type Opcao = z.output<typeof opcaoSchema>;

export const gestorFilialSchema = z.object({
  usuarioId: z.uuid(),
  logtoId: z.string(),
  nome: z.string().nullable(),
  filial: opcaoSchema.nullable(),
  departamentos: z.array(setorSchema),
});
export type GestorFilial = z.output<typeof gestorFilialSchema>;

/** `null` = sem restrição; as listas trazem as opções permitidas para o FiltroBar. */
export const meEscopoSchema = z.object({
  empresaIds: z.array(z.uuid()).nullable(),
  filialIds: z.array(z.uuid()).nullable(),
  departamentoIds: z.array(z.uuid()).nullable(),
  filiais: z.array(opcaoSchema),
  departamentos: z.array(opcaoSchema),
});
export type MeEscopo = z.output<typeof meEscopoSchema>;
