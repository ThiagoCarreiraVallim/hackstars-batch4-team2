import { describe, expect, it } from 'vitest';
import { compilarModulo } from '../__fixtures__/modulo';
import { escopoDaSessao } from '../auth/escopo';
import { IndicadoresModule } from './indicadores.module';
import { IndicadoresRepositorio, IndicadoresRepositorioDrizzle } from './indicadores.repositorio';
import { ESCOPO_INDICADORES } from './indicadores.service';

describe('IndicadoresModule', () => {
  it('liga o service ao repositório Drizzle e ao escopo da sessão (C4)', async () => {
    const modulo = await compilarModulo(IndicadoresModule);
    expect(modulo.get(IndicadoresRepositorio)).toBeInstanceOf(IndicadoresRepositorioDrizzle);
    expect(modulo.get(ESCOPO_INDICADORES)).toBe(escopoDaSessao);
    await modulo.close();
  });
});
