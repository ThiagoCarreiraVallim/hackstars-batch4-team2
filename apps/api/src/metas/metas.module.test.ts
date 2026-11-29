import { describe, expect, it } from 'vitest';
import { compilarModulo } from '../__fixtures__/modulo';
import { GastosDiretoDoBanco } from './gastos-direto';
import { FonteGastos } from './gastos.port';
import { MetasModule } from './metas.module';
import { MetasRepositorio, MetasRepositorioDrizzle } from './metas.repositorio';
import { MetasService } from './metas.service';

describe('MetasModule', () => {
  it('liga o service ao Drizzle e a fonte de gastos ao fallback do banco (até a C3)', async () => {
    const modulo = await compilarModulo(MetasModule);
    expect(modulo.get(MetasRepositorio)).toBeInstanceOf(MetasRepositorioDrizzle);
    expect(modulo.get(FonteGastos)).toBeInstanceOf(GastosDiretoDoBanco);
    expect(modulo.get(MetasService)).toBeInstanceOf(MetasService);
    await modulo.close();
  });
});
