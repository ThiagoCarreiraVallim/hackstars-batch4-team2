import { describe, expect, it } from 'vitest';
import { compilarModulo } from '../__fixtures__/modulo';
import { AbastecimentosModule } from './abastecimentos.module';
import {
  AbastecimentosRepositorio,
  AbastecimentosRepositorioDrizzle,
} from './abastecimentos.repositorio';

describe('AbastecimentosModule', () => {
  it('liga o service ao repositório Drizzle', async () => {
    const modulo = await compilarModulo(AbastecimentosModule);
    expect(modulo.get(AbastecimentosRepositorio)).toBeInstanceOf(AbastecimentosRepositorioDrizzle);
    await modulo.close();
  });
});
