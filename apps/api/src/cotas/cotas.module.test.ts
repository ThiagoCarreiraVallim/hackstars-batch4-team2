import { describe, expect, it } from 'vitest';
import { compilarModulo } from '../__fixtures__/modulo';
import { CotasModule } from './cotas.module';
import { CotasRepositorio, CotasRepositorioDrizzle } from './cotas.repositorio';
import { CotasService } from './cotas.service';

describe('CotasModule', () => {
  it('liga o service ao repositório Drizzle', async () => {
    const modulo = await compilarModulo(CotasModule);
    expect(modulo.get(CotasRepositorio)).toBeInstanceOf(CotasRepositorioDrizzle);
    expect(modulo.get(CotasService)).toBeInstanceOf(CotasService);
    await modulo.close();
  });
});
