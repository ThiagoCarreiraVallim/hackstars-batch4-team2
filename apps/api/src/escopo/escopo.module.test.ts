import { describe, expect, it } from 'vitest';
import { compilarModulo } from '../__fixtures__/modulo';
import { EscopoModule } from './escopo.module';
import { EscopoRepositorio, EscopoRepositorioDrizzle } from './escopo.repositorio';
import { EscopoService } from './escopo.service';

describe('EscopoModule', () => {
  it('liga o service ao repositório Drizzle', async () => {
    const modulo = await compilarModulo(EscopoModule);
    expect(modulo.get(EscopoRepositorio)).toBeInstanceOf(EscopoRepositorioDrizzle);
    expect(modulo.get(EscopoService)).toBeInstanceOf(EscopoService);
    await modulo.close();
  });
});
