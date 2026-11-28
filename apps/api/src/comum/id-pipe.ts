import { z } from 'zod';
import { ZodPipe } from './zod';

/** `@Param('id', idPipe)`: 400 se não for UUID. */
export const idPipe = new ZodPipe(z.uuid({ message: 'id deve ser um UUID.' }));
