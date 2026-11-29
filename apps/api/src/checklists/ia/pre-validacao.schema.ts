// POST /checklists/fotos/pre-validacao (multipart: `arquivo` + campos). camelCase aqui; a
// entrada chega em snake_case (ZodPipe) e a saída sai em snake_case.
import { z } from 'zod';

export const preValidarFotoSchema = z
  .object({
    /** Foto exigida do modelo (checklist_fotos_exigidas.id): dela sai a posição. */
    fotoExigidaId: z.uuid().optional(),
    /** Sem foto_exigida_id: a posição direto (frente, painel_hodometro...). */
    posicao: z
      .string()
      .trim()
      .regex(/^[a-z0-9_]{1,50}$/, 'posição em snake_case, ex.: lateral_direita')
      .optional(),
    /** Placa para conferir e km do último checklist; sem ele, essas regras ficam de fora. */
    veiculoId: z.uuid().optional(),
  })
  .refine((v) => v.fotoExigidaId || v.posicao, {
    message: 'Informe foto_exigida_id ou posicao.',
    path: ['fotoExigidaId'],
  });
export type PreValidarFoto = z.output<typeof preValidarFotoSchema>;

export const preValidacaoRespostaSchema = z.object({
  situacao: z.enum(['aprovada', 'reprovada', 'indefinida']),
  /** Texto curto para o condutor (null quando aprovada). */
  motivo: z.string().nullable(),
  dicas: z.array(z.string()),
  /** HMAC do sha256 com o resultado, vale 30 min. Vai no envio final (validacao_token). */
  validacaoToken: z.string().nullable(),
});
