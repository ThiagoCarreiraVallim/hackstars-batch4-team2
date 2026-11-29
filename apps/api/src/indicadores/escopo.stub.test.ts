import { describe, expect, it } from 'vitest';
import { DESENVOLVIMENTO, SERVICO } from '../auth/usuario-atual';
import { escopoDaSessao } from './escopo.stub';

describe('escopo.stub dos indicadores (C4)', () => {
  it('sem restrição até o C4 chegar', () => {
    expect(escopoDaSessao(SERVICO)).toEqual({});
    expect(escopoDaSessao(DESENVOLVIMENTO)).toEqual({});
  });
});
