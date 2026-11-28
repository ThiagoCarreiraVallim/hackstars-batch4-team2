import { Test } from '@nestjs/testing';
import { describe, expect, it } from 'vitest';
import { configTeste } from '../__fixtures__/config';
import { CoreModule } from '../core/core.module';
import type { Conexao } from '../core/tokens';
import { VeiculosModule } from './veiculos.module';
import { VeiculosRepositorio, VeiculosRepositorioDrizzle } from './veiculos.repositorio';
import { VeiculosService } from './veiculos.service';

describe('VeiculosModule', () => {
  it('liga o service ao repositório Drizzle', async () => {
    const conexao = { db: {}, sql: { end: async () => {} } } as unknown as Conexao;
    const modulo = await Test.createTestingModule({
      imports: [CoreModule.forRoot({ config: configTeste(), conexao }), VeiculosModule],
    }).compile();
    expect(modulo.get(VeiculosRepositorio)).toBeInstanceOf(VeiculosRepositorioDrizzle);
    expect(modulo.get(VeiculosService)).toBeInstanceOf(VeiculosService);
    await modulo.close();
  });
});
