import { Test } from '@nestjs/testing';
import { describe, expect, it, vi } from 'vitest';
import { configTeste } from '../__fixtures__/config';
import { AuditoriaService } from './auditoria.service';
import { CoreModule } from './core.module';
import { CONFIG, DB, type Conexao } from './tokens';

describe('CoreModule', () => {
  it('expõe config, db e auditoria e fecha a conexão no shutdown', async () => {
    const end = vi.fn().mockResolvedValue(undefined);
    const conexao = { db: { falso: true }, sql: { end } } as unknown as Conexao;
    const config = configTeste();
    const modulo = await Test.createTestingModule({
      imports: [CoreModule.forRoot({ config, conexao })],
    }).compile();

    expect(modulo.get(CONFIG)).toBe(config);
    expect(modulo.get(DB)).toEqual({ falso: true });
    expect(modulo.get(AuditoriaService)).toBeInstanceOf(AuditoriaService);

    await modulo.close();
    expect(end).toHaveBeenCalled();
  });
});
