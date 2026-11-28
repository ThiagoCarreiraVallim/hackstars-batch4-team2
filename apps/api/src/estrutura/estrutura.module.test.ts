import { Test } from '@nestjs/testing';
import { describe, expect, it } from 'vitest';
import { configTeste } from '../__fixtures__/config';
import { CoreModule } from '../core/core.module';
import type { Conexao } from '../core/tokens';
import { EstruturaModule } from './estrutura.module';
import { EstruturaRepositorio, EstruturaRepositorioDrizzle } from './estrutura.repositorio';
import { EstruturaService } from './estrutura.service';

describe('EstruturaModule', () => {
  it('liga o service ao repositório Drizzle', async () => {
    const conexao = { db: {}, sql: { end: async () => {} } } as unknown as Conexao;
    const modulo = await Test.createTestingModule({
      imports: [CoreModule.forRoot({ config: configTeste(), conexao }), EstruturaModule],
    }).compile();
    expect(modulo.get(EstruturaRepositorio)).toBeInstanceOf(EstruturaRepositorioDrizzle);
    expect(modulo.get(EstruturaService)).toBeInstanceOf(EstruturaService);
    await modulo.close();
  });
});
