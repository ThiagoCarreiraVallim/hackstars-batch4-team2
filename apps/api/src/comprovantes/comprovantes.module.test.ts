import { describe, expect, it } from 'vitest';
import { compilarModulo } from '../__fixtures__/modulo';
import { ComprovantesModule } from './comprovantes.module';
import {
  ComprovantesRepositorio,
  ComprovantesRepositorioDrizzle,
} from './comprovantes.repositorio';
import { ComprovantesService } from './comprovantes.service';

describe('ComprovantesModule', () => {
  it('liga o service ao repositório Drizzle', async () => {
    const modulo = await compilarModulo(ComprovantesModule);
    expect(modulo.get(ComprovantesRepositorio)).toBeInstanceOf(ComprovantesRepositorioDrizzle);
    expect(modulo.get(ComprovantesService)).toBeInstanceOf(ComprovantesService);
    await modulo.close();
  });
});
