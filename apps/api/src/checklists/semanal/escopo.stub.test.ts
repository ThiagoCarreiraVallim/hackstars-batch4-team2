import { describe, expect, it } from 'vitest';
import { DESENVOLVIMENTO, SERVICO } from '../../auth/usuario-atual';
import { ESCOPO_STUB, departamentosDoGestor, escopoDaSessao } from './escopo.stub';

describe('escopo.stub (C4)', () => {
  it('sessão e gestor sem restrição até o C4 chegar', async () => {
    expect(escopoDaSessao(SERVICO)).toEqual({});
    expect(escopoDaSessao(DESENVOLVIMENTO)).toEqual({});
    expect(await departamentosDoGestor('00000000-0000-4000-8000-000000000001')).toBeUndefined();
    expect(ESCOPO_STUB.escopoDaSessao).toBe(escopoDaSessao);
  });
});
