// Assistente no chat web (#105): corpo do POST /assistente/chat (contrato em @frota/domain ›
// assistente.ts) e o histórico que o agente devolve do checkpointer.
import { eventoArtifactSchema, pedidoChatSchema } from '@frota/domain';
import { z } from 'zod';

export { pedidoChatSchema };
export type { PedidoChat } from '@frota/domain';

/** Uma conversa da lista (as falas ficam no checkpointer do agente). */
export interface Conversa {
  id: string;
  titulo: string;
  criadoEm: Date;
  atualizadoEm: Date;
}

/** GET {AGENTE_URL}/chat/conversas/:id, validado antes de repassar (R7). */
export const historicoAgenteSchema = z.object({
  conversa_id: z.string(),
  mensagens: z.array(
    z.object({
      id: z.string().nullable(),
      papel: z.enum(['usuario', 'assistente']),
      texto: z.string(),
      /** Os mesmos `data` do evento `artifact` do stream. */
      artefatos: z.array(eventoArtifactSchema).optional(),
      /** A chamada de cada artefato (#107: o "Fixar no painel" precisa da consulta). */
      chamadas: z
        .array(
          z.object({ id: z.string(), nome: z.string(), args: z.record(z.string(), z.unknown()) }),
        )
        .optional(),
    }),
  ),
  pendente: z
    .object({
      id: z.string().nullable(),
      acoes: z.array(z.record(z.string(), z.unknown())),
      texto: z.string(),
    })
    .nullable(),
});
export type HistoricoAgente = z.output<typeof historicoAgenteSchema>;
