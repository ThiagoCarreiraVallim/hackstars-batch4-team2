import { describe, expect, it } from 'vitest';
import { compilarModulo } from '../__fixtures__/modulo';
import { ESCOPO_INDICADORES, escopoDaSessao } from './escopo.stub';
import { IndicadoresModule } from './indicadores.module';
import { IndicadoresRepositorio, IndicadoresRepositorioDrizzle } from './indicadores.repositorio';

describe('IndicadoresModule', () => {
  it('liga o service ao repositório Drizzle e ao escopo stub (C4)', async () => {
    const modulo = await compilarModulo(IndicadoresModule);
    expect(modulo.get(IndicadoresRepositorio)).toBeInstanceOf(IndicadoresRepositorioDrizzle);
    expect(modulo.get(ESCOPO_INDICADORES)).toBe(escopoDaSessao);
    await modulo.close();
  });
});
