import { describe, expect, it } from 'vitest';
import { compilarModulo } from '../__fixtures__/modulo';
import { RegrasAbastecimentoModule } from './regras-abastecimento.module';
import {
  RegrasAbastecimentoRepositorio,
  RegrasAbastecimentoRepositorioDrizzle,
} from './regras-abastecimento.repositorio';

describe('RegrasAbastecimentoModule', () => {
  it('liga o service ao repositório Drizzle', async () => {
    const modulo = await compilarModulo(RegrasAbastecimentoModule);
    expect(modulo.get(RegrasAbastecimentoRepositorio)).toBeInstanceOf(
      RegrasAbastecimentoRepositorioDrizzle,
    );
    await modulo.close();
  });
});
