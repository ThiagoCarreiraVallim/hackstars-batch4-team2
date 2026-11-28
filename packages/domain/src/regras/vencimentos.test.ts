import { describe, expect, it } from 'vitest';
import { diaEmMt, situacaoVencimento } from './vencimentos';

// 28/11/2026 às 22:30 em MT = 29/11 02:30 UTC: "hoje" ainda é 28/11 em MT
const AGORA = new Date('2026-11-29T02:30:00Z');
const dia = (iso: string) => new Date(`${iso}T00:00:00Z`);

describe('situacaoVencimento', () => {
  it('usa o dia de Mato Grosso, não o de UTC', () => {
    expect(diaEmMt(AGORA)).toBe(Date.UTC(2026, 10, 28));
    expect(situacaoVencimento(dia('2026-11-28'), AGORA)).toEqual({
      situacao: 'vencendo',
      dias: 0,
      motivo: 'Vence hoje.',
    });
  });

  it('vencido com dias negativos', () => {
    expect(situacaoVencimento(dia('2026-11-27'), AGORA)).toMatchObject({
      situacao: 'vencido',
      dias: -1,
      motivo: 'Venceu há 1 dia.',
    });
    expect(situacaoVencimento(dia('2026-10-01'), AGORA).motivo).toBe('Venceu há 58 dias.');
  });

  it('vencendo dentro da antecedência e em dia depois dela', () => {
    expect(situacaoVencimento(dia('2026-11-29'), AGORA).motivo).toBe('Vence em 1 dia.');
    expect(situacaoVencimento(dia('2026-12-28'), AGORA)).toMatchObject({
      situacao: 'vencendo',
      dias: 30,
    });
    expect(situacaoVencimento(dia('2026-12-29'), AGORA)).toMatchObject({
      situacao: 'em_dia',
      dias: 31,
    });
    expect(situacaoVencimento(dia('2026-12-05'), AGORA, 5).situacao).toBe('em_dia');
  });

  it('sem data ou data inválida', () => {
    expect(situacaoVencimento(null, AGORA).situacao).toBe('sem_data');
    expect(situacaoVencimento(new Date('x'), AGORA).dias).toBeNull();
  });
});
