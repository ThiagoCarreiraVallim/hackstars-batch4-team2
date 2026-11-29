// Resposta de GET /checklists/:id/validacao (camelCase aqui; sai em snake_case). Na API os
// nomes são da tela: aprovada → ok e recusada → reprovada.
import { z } from 'zod';

export const SITUACOES_API = ['pendente', 'ok', 'alerta', 'reprovada'] as const;
export type SituacaoApi = (typeof SITUACOES_API)[number];

export const validacaoChecklistSchema = z.object({
  checklistId: z.uuid(),
  /** Só a foto mais recente de cada posição: reprovada > pendente > alerta > ok. */
  situacao: z.enum(SITUACOES_API),
  /** Alguma posição precisa de foto nova (reenviar em POST /checklists/:id/fotos). */
  pendenteDeFoto: z.boolean(),
  fotosRefazer: z.array(z.string()),
  /** Todas as fotos, em ordem de envio. */
  fotos: z.array(
    z.object({
      fotoId: z.uuid(),
      posicao: z.string(),
      situacao: z.enum(SITUACOES_API),
      motivos: z.array(z.object({ codigo: z.string(), mensagem: z.string() })),
      kmLido: z.number().int().nullable(),
      placaLida: z.string().nullable(),
      validadoEm: z.date().nullable(),
      tentativas: z.number().int(),
    }),
  ),
  /** Sempre vazio por enquanto (o Rekognition não detecta dano); mantido para a tela. */
  danosSugeridos: z.array(z.object({ posicao: z.string(), descricao: z.string() })),
});
export type ValidacaoChecklist = z.output<typeof validacaoChecklistSchema>;
