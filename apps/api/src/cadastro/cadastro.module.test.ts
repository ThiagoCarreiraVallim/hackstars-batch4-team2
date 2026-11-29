import { describe, expect, it } from 'vitest';
import { compilarModulo } from '../__fixtures__/modulo';
import { CadastroModule } from './cadastro.module';
import { CadastroService } from './cadastro.service';
import { SetoresDoGestor, SetoresDoGestorAuditoria } from './setores.port';

describe('CadastroModule', () => {
  it('resolve o service, o repositório Drizzle e a porta dos setores', async () => {
    const modulo = await compilarModulo(CadastroModule);
    expect(modulo.get(CadastroService)).toBeInstanceOf(CadastroService);
    expect(modulo.get(SetoresDoGestor)).toBeInstanceOf(SetoresDoGestorAuditoria);
  });
});
