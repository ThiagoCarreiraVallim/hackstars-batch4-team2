import { Test } from '@nestjs/testing';
import { describe, expect, it } from 'vitest';
import { configTeste } from '../__fixtures__/config';
import { CoreModule } from '../core/core.module';
import type { Conexao } from '../core/tokens';
import { EscopoModule } from './escopo.module';
import { EscopoRepositorio, EscopoRepositorioDrizzle } from './escopo.repositorio';
import { EscopoService } from './escopo.service';

describe('EscopoModule', () => {
  it('liga o service ao repositório Drizzle', async () => {
    const conexao = { db: {}, sql: { end: async () => {} } } as unknown as Conexao;
    const modulo = await Test.createTestingModule({
      imports: [CoreModule.forRoot({ config: configTeste(), conexao }), EscopoModule],
    }).compile();
    expect(modulo.get(EscopoRepositorio)).toBeInstanceOf(EscopoRepositorioDrizzle);
    expect(modulo.get(EscopoService)).toBeInstanceOf(EscopoService);
    await modulo.close();
  });
});
