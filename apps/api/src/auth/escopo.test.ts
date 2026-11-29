import { describe, expect, it } from 'vitest';
import { escopoDaSessao } from './escopo';
import { DESENVOLVIMENTO } from './usuario-atual';

describe('escopoDaSessao (stub do C4)', () => {
  it('sem restrição enquanto o C4 não entra', () => {
    expect(escopoDaSessao(DESENVOLVIMENTO)).toEqual({});
  });
});
