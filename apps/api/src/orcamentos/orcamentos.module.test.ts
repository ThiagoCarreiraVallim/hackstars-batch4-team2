import { describe, expect, it } from 'vitest';
import { compilarModulo } from '../__fixtures__/modulo';
import { OrcamentosModule } from './orcamentos.module';
import { OrcamentosRepositorio, OrcamentosRepositorioDrizzle } from './orcamentos.repositorio';

describe('OrcamentosModule', () => {
  it('liga o service ao repositório Drizzle', async () => {
    const modulo = await compilarModulo(OrcamentosModule);
    expect(modulo.get(OrcamentosRepositorio)).toBeInstanceOf(OrcamentosRepositorioDrizzle);
    await modulo.close();
  });
});
