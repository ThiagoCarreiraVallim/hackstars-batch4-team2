import { describe, expect, it } from 'vitest';
import { compilarModulo } from '../__fixtures__/modulo';
import { PessoasModule } from './pessoas.module';
import { PessoasRepositorio, PessoasRepositorioDrizzle } from './pessoas.repositorio';
import { PessoasService } from './pessoas.service';

describe('PessoasModule', () => {
  it('liga o service ao repositório Drizzle', async () => {
    const modulo = await compilarModulo(PessoasModule);
    expect(modulo.get(PessoasRepositorio)).toBeInstanceOf(PessoasRepositorioDrizzle);
    expect(modulo.get(PessoasService)).toBeInstanceOf(PessoasService);
    await modulo.close();
  });
});
