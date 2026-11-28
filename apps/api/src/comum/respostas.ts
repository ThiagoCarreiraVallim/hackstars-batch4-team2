// Atalhos dos controllers: documentação da resposta a partir do schema zod e pipe de id.
import { z } from 'zod';
import { ZodPipe, esquemaOpenApi } from './zod';

/** `@ApiOkResponse(respostaLista(schema))` */
export const respostaLista = (schema: z.ZodType) => ({
  schema: { type: 'array' as const, items: esquemaOpenApi(schema, 'output') },
});

/** `@ApiOkResponse(respostaUm(schema))` */
export const respostaUm = (schema: z.ZodType) => ({ schema: esquemaOpenApi(schema, 'output') });

/** `@Param('id', idPipe)` */
export const idPipe = new ZodPipe(z.uuid({ message: 'id deve ser um UUID.' }));
