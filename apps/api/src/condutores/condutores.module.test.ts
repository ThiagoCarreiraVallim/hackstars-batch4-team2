import { describe, expect, it } from 'vitest';
import { compilarModulo } from '../__fixtures__/modulo';
import { CondutoresModule } from './condutores.module';
import { CondutoresRepositorio, CondutoresRepositorioDrizzle } from './condutores.repositorio';
import { CondutoresService } from './condutores.service';

describe('CondutoresModule', () => {
  it('liga o service ao repositório Drizzle', async () => {
    const modulo = await compilarModulo(CondutoresModule);
    expect(modulo.get(CondutoresRepositorio)).toBeInstanceOf(CondutoresRepositorioDrizzle);
    expect(modulo.get(CondutoresService)).toBeInstanceOf(CondutoresService);
    await modulo.close();
  });
});
