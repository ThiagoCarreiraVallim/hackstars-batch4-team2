import { describe, expect, it } from 'vitest';
import { compilarModulo } from '../__fixtures__/modulo';
import { KmRegistrosModule } from './km-registros.module';
import { KmRegistrosRepositorio, KmRegistrosRepositorioDrizzle } from './km-registros.repositorio';
import { KmRegistrosService } from './km-registros.service';

describe('KmRegistrosModule', () => {
  it('liga o service ao repositório Drizzle', async () => {
    const modulo = await compilarModulo(KmRegistrosModule);
    expect(modulo.get(KmRegistrosRepositorio)).toBeInstanceOf(KmRegistrosRepositorioDrizzle);
    expect(modulo.get(KmRegistrosService)).toBeInstanceOf(KmRegistrosService);
    await modulo.close();
  });
});
