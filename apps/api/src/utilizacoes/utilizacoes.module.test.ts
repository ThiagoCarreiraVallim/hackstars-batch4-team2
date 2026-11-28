import { describe, expect, it } from 'vitest';
import { compilarModulo } from '../__fixtures__/modulo';
import { UtilizacoesModule } from './utilizacoes.module';
import { UtilizacoesRepositorio, UtilizacoesRepositorioDrizzle } from './utilizacoes.repositorio';
import { UtilizacoesService } from './utilizacoes.service';

describe('UtilizacoesModule', () => {
  it('liga o service ao repositório Drizzle', async () => {
    const modulo = await compilarModulo(UtilizacoesModule);
    expect(modulo.get(UtilizacoesRepositorio)).toBeInstanceOf(UtilizacoesRepositorioDrizzle);
    expect(modulo.get(UtilizacoesService)).toBeInstanceOf(UtilizacoesService);
    await modulo.close();
  });
});
