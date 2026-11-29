import { describe, expect, it } from 'vitest';
import { compilarModulo } from '../__fixtures__/modulo';
import { NotaFrotaModule } from './nota-frota.module';
import { NotaFrotaRepositorio, NotaFrotaRepositorioDrizzle } from './nota-frota.repositorio';
import { NotaFrotaService } from './nota-frota.service';

describe('NotaFrotaModule', () => {
  it('liga o service ao repositório Drizzle', async () => {
    const modulo = await compilarModulo(NotaFrotaModule);
    expect(modulo.get(NotaFrotaRepositorio)).toBeInstanceOf(NotaFrotaRepositorioDrizzle);
    expect(modulo.get(NotaFrotaService)).toBeInstanceOf(NotaFrotaService);
    await modulo.close();
  });
});
