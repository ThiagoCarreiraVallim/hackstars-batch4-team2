import { describe, expect, it } from 'vitest';
import { CODIGO_OS_REGEX, diaCodigoOs, gerarCodigoOs, proximoSequencialOs } from './codigo-os';

describe('código da OS', () => {
  it('usa a data de Cuiabá (UTC-4)', () => {
    // 02:30 UTC do dia 29 ainda é dia 28 em Cuiabá
    expect(diaCodigoOs(new Date('2026-11-29T02:30:00Z'))).toBe('20261128');
    expect(diaCodigoOs(new Date('2026-11-28T08:12:00-04:00'))).toBe('20261128');
  });

  it('gera OS-AAAAMMDD-NNNN', () => {
    const codigo = gerarCodigoOs(new Date('2026-11-28T08:12:00-04:00'), 7);
    expect(codigo).toBe('OS-20261128-0007');
    expect(CODIGO_OS_REGEX.test(codigo)).toBe(true);
  });

  it('recusa sequencial fora de 1..9999', () => {
    const agora = new Date('2026-11-28T12:00:00-04:00');
    expect(() => gerarCodigoOs(agora, 0)).toThrow(RangeError);
    expect(() => gerarCodigoOs(agora, 10_000)).toThrow(RangeError);
    expect(() => gerarCodigoOs(agora, 1.5)).toThrow(RangeError);
  });

  it('calcula o próximo sequencial do dia', () => {
    expect(proximoSequencialOs(null)).toBe(1);
    expect(proximoSequencialOs('OS-20261128-0041')).toBe(42);
    expect(() => proximoSequencialOs('OS-1')).toThrow();
  });
});
