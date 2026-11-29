import { describe, expect, it } from 'vitest';
import { compilarModulo } from '../__fixtures__/modulo';
import { EconomiaModule } from './economia.module';
import { EconomiaRepositorio, EconomiaRepositorioDrizzle } from './economia.repositorio';
import { EconomiaService } from './economia.service';

describe('EconomiaModule', () => {
  it('liga o service ao repositório Drizzle', async () => {
    const modulo = await compilarModulo(EconomiaModule);
    expect(modulo.get(EconomiaRepositorio)).toBeInstanceOf(EconomiaRepositorioDrizzle);
    expect(modulo.get(EconomiaService)).toBeInstanceOf(EconomiaService);
    await modulo.close();
  });
});
