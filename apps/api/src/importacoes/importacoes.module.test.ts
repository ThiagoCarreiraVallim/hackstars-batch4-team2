import { describe, expect, it } from 'vitest';
import { compilarModulo } from '../__fixtures__/modulo';
import { ImportacoesModule } from './importacoes.module';
import { ImportacoesRepositorio, ImportacoesRepositorioDrizzle } from './importacoes.repositorio';

describe('ImportacoesModule', () => {
  it('liga o service ao repositório Drizzle', async () => {
    const modulo = await compilarModulo(ImportacoesModule);
    expect(modulo.get(ImportacoesRepositorio)).toBeInstanceOf(ImportacoesRepositorioDrizzle);
    await modulo.close();
  });
});
