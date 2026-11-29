import { describe, expect, it } from 'vitest';
import { compilarModulo } from '../__fixtures__/modulo';
import { GastosDoIndicadores } from './gastos-c3.adapter';
import { FonteGastos } from './gastos.port';
import { MetasModule } from './metas.module';
import { MetasRepositorio, MetasRepositorioDrizzle } from './metas.repositorio';
import { MetasService } from './metas.service';

describe('MetasModule', () => {
  it('liga o service ao Drizzle e a fonte de gastos ao serviço da C3', async () => {
    const modulo = await compilarModulo(MetasModule);
    expect(modulo.get(MetasRepositorio)).toBeInstanceOf(MetasRepositorioDrizzle);
    expect(modulo.get(FonteGastos)).toBeInstanceOf(GastosDoIndicadores);
    expect(modulo.get(MetasService)).toBeInstanceOf(MetasService);
    await modulo.close();
  });
});
