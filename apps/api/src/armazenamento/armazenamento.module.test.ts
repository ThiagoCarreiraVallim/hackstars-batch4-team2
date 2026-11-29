import { Test } from '@nestjs/testing';
import { describe, expect, it } from 'vitest';
import { configTeste } from '../__fixtures__/config';
import { CoreModule } from '../core/core.module';
import type { Conexao } from '../core/tokens';
import { Armazenamento, ArmazenamentoLocal } from './armazenamento';
import { ArmazenamentoModule } from './armazenamento.module';
import { ArquivosTemporariosService } from './arquivos-temporarios';
import { EvidenciasService } from './evidencias.service';

describe('ArmazenamentoModule', () => {
  it('usa o driver local por padrão e expõe o EvidenciasService', async () => {
    const conexao = { db: {}, sql: { end: async () => {} } } as unknown as Conexao;
    const modulo = await Test.createTestingModule({
      imports: [CoreModule.forRoot({ config: configTeste(), conexao }), ArmazenamentoModule],
    }).compile();
    expect(modulo.get(Armazenamento)).toBeInstanceOf(ArmazenamentoLocal);
    expect(modulo.get(EvidenciasService)).toBeInstanceOf(EvidenciasService);
    expect(modulo.get(ArquivosTemporariosService)).toBeInstanceOf(ArquivosTemporariosService);
    await modulo.close();
  });
});
