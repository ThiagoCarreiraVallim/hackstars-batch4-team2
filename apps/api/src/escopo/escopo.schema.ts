// DTOs do escopo por setor (C4): setores do gestor de filial e `GET /me/escopo`.
// JSON em snake_case (o ZodPipe e o SnakeCaseInterceptor convertem).
import { z } from 'zod';
import { idUsuarioSchema } from '../gestao-usuarios/gestao-usuarios.schema';

/** id do Logto na rota `/usuarios/:logtoId/departamentos`. */
export const logtoIdSchema = idUsuarioSchema;

export const filtrosGestoresSchema = z.object({ filialId: z.uuid().optional() });
export type FiltrosGestores = z.output<typeof filtrosGestoresSchema>;

/**
 * Quantidade e existência dos setores são regras de negócio com mensagem própria (422), por
 * isso o schema só garante que são UUIDs.
 */
export const definirSetoresSchema = z.object({ departamentoIds: z.array(z.uuid()) });
export type DefinirSetores = z.output<typeof definirSetoresSchema>;

export const MAX_SETORES = 20;

export const setorRespostaSchema = z.object({
  id: z.uuid(),
  nome: z.string(),
  ativo: z.boolean(),
});
export type SetorResposta = z.output<typeof setorRespostaSchema>;

export const gestorFilialRespostaSchema = z.object({
  usuarioId: z.uuid(),
  logtoId: z.string(),
  nome: z.string().nullable(),
  filial: z.object({ id: z.uuid(), nome: z.string() }).nullable(),
  departamentos: z.array(setorRespostaSchema),
});
export type GestorFilialResposta = z.output<typeof gestorFilialRespostaSchema>;

const opcaoSchema = z.object({ id: z.uuid(), nome: z.string() });

/** `null` = sem restrição. As listas `filiais` e `departamentos` são as opções do FiltroBar. */
export const meEscopoRespostaSchema = z.object({
  empresaIds: z.array(z.uuid()).nullable(),
  filialIds: z.array(z.uuid()).nullable(),
  departamentoIds: z.array(z.uuid()).nullable(),
  filiais: z.array(opcaoSchema),
  departamentos: z.array(opcaoSchema),
});
export type MeEscopoResposta = z.output<typeof meEscopoRespostaSchema>;
