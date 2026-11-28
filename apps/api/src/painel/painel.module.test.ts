import { describe, expect, it } from 'vitest';
import { compilarModulo } from '../__fixtures__/modulo';
import { PainelModule } from './painel.module';
import { PainelRepositorio, PainelRepositorioDrizzle } from './painel.repositorio';

describe('PainelModule', () => {
  it('liga o service ao repositório Drizzle', async () => {
    const modulo = await compilarModulo(PainelModule);
    expect(modulo.get(PainelRepositorio)).toBeInstanceOf(PainelRepositorioDrizzle);
    await modulo.close();
  });
});
