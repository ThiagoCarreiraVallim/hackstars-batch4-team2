import { describe, expect, it } from 'vitest';
import { compilarModulo } from '../__fixtures__/modulo';
import { ManutencaoModule } from './manutencao.module';
import { ManutencaoRepositorio, ManutencaoRepositorioDrizzle } from './manutencao.repositorio';

describe('ManutencaoModule', () => {
  it('liga o service ao repositório Drizzle', async () => {
    const modulo = await compilarModulo(ManutencaoModule);
    expect(modulo.get(ManutencaoRepositorio)).toBeInstanceOf(ManutencaoRepositorioDrizzle);
    await modulo.close();
  });
});
