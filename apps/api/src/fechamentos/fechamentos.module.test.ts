import { describe, expect, it } from 'vitest';
import { compilarModulo } from '../__fixtures__/modulo';
import { FechamentosModule } from './fechamentos.module';
import { FechamentosRepositorio, FechamentosRepositorioDrizzle } from './fechamentos.repositorio';
import { FechamentosService } from './fechamentos.service';

describe('FechamentosModule', () => {
  it('liga o service ao repositório Drizzle', async () => {
    const modulo = await compilarModulo(FechamentosModule);
    expect(modulo.get(FechamentosRepositorio)).toBeInstanceOf(FechamentosRepositorioDrizzle);
    expect(modulo.get(FechamentosService)).toBeInstanceOf(FechamentosService);
    await modulo.close();
  });
});
