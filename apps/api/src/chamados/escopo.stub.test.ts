import { describe, expect, it } from 'vitest';
import { SERVICO } from '../auth/usuario-atual';
import { escopoDaSessao } from './escopo.stub';

describe('escopo dos chamados (stub do C4)', () => {
  it('não restringe nada enquanto o C4 não chega', () => {
    expect(escopoDaSessao(SERVICO)).toEqual({});
  });
});
