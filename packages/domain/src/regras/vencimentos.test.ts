import { describe, expect, it } from 'vitest';
import { diaEmMt, situacaoCrlv, situacaoRevisao, situacaoVencimento } from './vencimentos';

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

describe('situacaoRevisao', () => {
  it('a pior entre data e km', () => {
    expect(
      situacaoRevisao(
        { dataPrevista: dia('2027-06-01'), kmPrevisto: 20_000, kmAtual: 19_500 },
        AGORA,
      ),
    ).toMatchObject({ situacao: 'vencendo', kmRestante: 500 });
    expect(
      situacaoRevisao(
        { dataPrevista: dia('2026-11-01'), kmPrevisto: 30_000, kmAtual: 10_000 },
        AGORA,
      ),
    ).toMatchObject({ situacao: 'vencido', kmRestante: 20_000 });
    expect(
      situacaoRevisao({ dataPrevista: null, kmPrevisto: 10_000, kmAtual: 10_200 }, AGORA),
    ).toEqual({
      situacao: 'vencido',
      dias: null,
      kmRestante: -200,
      motivo: 'Passou 200 km do previsto.',
    });
  });

  it('só data, em dia por km e antecedências próprias', () => {
    expect(
      situacaoRevisao({ dataPrevista: dia('2026-12-01'), kmPrevisto: null, kmAtual: 0 }, AGORA),
    ).toMatchObject({ situacao: 'vencendo', kmRestante: null });
    const r = situacaoRevisao(
      { dataPrevista: dia('2027-06-01'), kmPrevisto: 20_000, kmAtual: 19_500 },
      AGORA,
      { kmAlerta: 100 },
    );
    expect(r.situacao).toBe('em_dia');
    expect(r.motivo).toBe('Vence em 185 dias. Faltam 500 km.');
  });
});

describe('situacaoCrlv', () => {
  it('vence no mês corrente ou no próximo = vence_em_breve (dia de MT)', () => {
    expect(situacaoCrlv(dia('2026-11-28'), AGORA)).toBe('vence_em_breve');
    expect(situacaoCrlv(dia('2026-12-31'), AGORA)).toBe('vence_em_breve');
    expect(situacaoCrlv(dia('2027-01-01'), AGORA)).toBe('em_dia');
  });

  it('data passada = vencido; sem data = sem_documento', () => {
    expect(situacaoCrlv(dia('2026-11-27'), AGORA)).toBe('vencido');
    expect(situacaoCrlv(null, AGORA)).toBe('sem_documento');
    expect(situacaoCrlv(new Date('x'), AGORA)).toBe('sem_documento');
  });

  it('virada de ano: em dezembro, janeiro ainda é "em breve"', () => {
    const dezembro = new Date('2026-12-10T12:00:00Z');
    expect(situacaoCrlv(dia('2027-01-31'), dezembro)).toBe('vence_em_breve');
    expect(situacaoCrlv(dia('2027-02-01'), dezembro)).toBe('em_dia');
  });
});
