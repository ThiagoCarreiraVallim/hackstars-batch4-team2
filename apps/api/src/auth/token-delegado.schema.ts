// POST /auth/token-delegado (#99): corpo `{ usuario_id }` (id em `usuarios`).
import { z } from 'zod';

export const emitirTokenDelegadoSchema = z.object({ usuarioId: z.uuid() });
export type EmitirTokenDelegado = z.output<typeof emitirTokenDelegadoSchema>;
