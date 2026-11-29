import { describe, expect, it } from 'vitest';
import { compilarModulo } from '../__fixtures__/modulo';
import { ConciliacaoModule } from './conciliacao.module';
import { ConciliacaoRepositorio, ConciliacaoRepositorioDrizzle } from './conciliacao.repositorio';
import { ConciliacaoService } from './conciliacao.service';

describe('ConciliacaoModule', () => {
  it('liga o service ao repositório Drizzle', async () => {
    const modulo = await compilarModulo(ConciliacaoModule);
    expect(modulo.get(ConciliacaoRepositorio)).toBeInstanceOf(ConciliacaoRepositorioDrizzle);
    expect(modulo.get(ConciliacaoService)).toBeInstanceOf(ConciliacaoService);
    await modulo.close();
  });
});
