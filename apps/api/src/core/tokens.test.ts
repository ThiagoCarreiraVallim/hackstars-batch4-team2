import { describe, expect, it } from 'vitest';
import { CONEXAO, CONFIG, DB } from './tokens';

describe('tokens de injeção', () => {
  it('são símbolos distintos', () => {
    expect(new Set([CONFIG, DB, CONEXAO]).size).toBe(3);
    expect(typeof DB).toBe('symbol');
  });
});
