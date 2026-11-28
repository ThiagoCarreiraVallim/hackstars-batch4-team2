import { Test } from '@nestjs/testing';
import { describe, expect, it } from 'vitest';
import { configTeste } from '../__fixtures__/config';
import { CoreModule } from '../core/core.module';
import type { Conexao } from '../core/tokens';
import { AuthGuard } from './auth.guard';
import { AuthModule } from './auth.module';
import { UsuariosService } from './usuarios.service';

describe('AuthModule', () => {
  it('resolve guard, service e verificador', async () => {
    const conexao = { db: {}, sql: { end: async () => {} } } as unknown as Conexao;
    const modulo = await Test.createTestingModule({
      imports: [CoreModule.forRoot({ config: configTeste(), conexao }), AuthModule],
    }).compile();
    expect(modulo.get(AuthGuard)).toBeInstanceOf(AuthGuard);
    expect(modulo.get(UsuariosService)).toBeInstanceOf(UsuariosService);
    await modulo.close();
  });
});
