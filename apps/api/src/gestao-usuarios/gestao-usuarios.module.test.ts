import { Test } from '@nestjs/testing';
import { describe, expect, it } from 'vitest';
import { configTeste } from '../__fixtures__/config';
import { CoreModule } from '../core/core.module';
import type { Conexao } from '../core/tokens';
import {
  GestaoUsuariosRepositorio,
  GestaoUsuariosRepositorioLogto,
} from './gestao-usuarios.repositorio';
import { GestaoUsuariosModule } from './gestao-usuarios.module';
import { GestaoUsuariosService } from './gestao-usuarios.service';

describe('GestaoUsuariosModule', () => {
  it('resolve o service e o repositório sobre o Logto', async () => {
    const conexao = { db: {}, sql: { end: async () => {} } } as unknown as Conexao;
    const modulo = await Test.createTestingModule({
      imports: [CoreModule.forRoot({ config: configTeste(), conexao }), GestaoUsuariosModule],
    }).compile();
    expect(modulo.get(GestaoUsuariosService)).toBeInstanceOf(GestaoUsuariosService);
    expect(modulo.get(GestaoUsuariosRepositorio)).toBeInstanceOf(GestaoUsuariosRepositorioLogto);
    await modulo.close();
  });
});
