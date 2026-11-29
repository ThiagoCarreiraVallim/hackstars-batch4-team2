import { describe, expect, it } from 'vitest';
import {
  atalhosPeriodo,
  mesAtual,
  mesesEntre,
  mesesSelecionaveis,
  periodoAnterior,
  periodoDe,
  rotuloMes,
  somarMeses,
} from './periodo';

const AGORA = new Date('2026-11-28T15:00:00Z');

describe('período do painel', () => {
  it('mês corrente no fuso de Cuiabá', () => {
    expect(mesAtual(new Date('2026-12-01T03:30:00Z'))).toBe('2026-11');
    expect(mesAtual(new Date('2026-12-01T04:00:00Z'))).toBe('2026-12');
  });

  it('soma meses, lista e rótulos', () => {
    expect(somarMeses('2026-01', -1)).toBe('2025-12');
    expect(somarMeses('2025-12', 13)).toBe('2027-01');
    expect(mesesEntre('2025-11', '2026-02')).toEqual(['2025-11', '2025-12', '2026-01', '2026-02']);
    expect(rotuloMes('2026-01')).toBe('jan/26');
    expect(mesesSelecionaveis(AGORA)).toHaveLength(24);
    expect(mesesSelecionaveis(AGORA)[0]).toBe('2026-11');
  });

  it('atalhos do v14', () => {
    expect(atalhosPeriodo(AGORA)).toEqual([
      { id: '12m', rotulo: '12 meses completos', de: '2025-11', ate: '2026-10' },
      { id: 'ano', rotulo: 'Ano 2026', de: '2026-01', ate: '2026-11' },
      { id: 'tudo', rotulo: 'Tudo', de: '2024-12', ate: '2026-11' },
    ]);
  });

  it('padrão = 12 meses completos; mês atual marca "(mês atual em andamento)"', () => {
    const padrao = periodoDe({}, AGORA);
    expect(padrao).toMatchObject({
      de: '2025-11',
      ate: '2026-10',
      atalho: '12m',
      incluiMesAtual: false,
    });
    expect(padrao.rotulo).toBe('12 meses completos');
    expect(padrao.meses).toHaveLength(12);

    const ano = periodoDe({ de: '2026-01', ate: '2026-11' }, AGORA);
    expect(ano.rotulo).toBe('Ano 2026 (mês atual em andamento)');
    expect(ano.incluiMesAtual).toBe(true);

    expect(periodoDe({ de: '2026-03', ate: '2026-03' }, AGORA).rotulo).toBe('mar/2026');
    expect(periodoDe({ de: '2026-02', ate: '2026-04' }, AGORA).rotulo).toBe('fev/2026 a abr/2026');
  });

  it('inválido volta ao padrão', () => {
    for (const busca of [
      { de: '2026-05', ate: '2026-01' },
      { de: '2020-01', ate: '2026-01' },
      { de: 'x', ate: '2026-01' },
      { de: ['2026-01'], ate: undefined },
    ]) {
      expect(periodoDe(busca, AGORA).atalho).toBe('12m');
    }
  });

  it('período anterior de mesmo tamanho logo antes', () => {
    expect(periodoAnterior({ de: '2026-01', ate: '2026-03' })).toEqual({
      de: '2025-10',
      ate: '2025-12',
    });
    expect(periodoAnterior({ de: '2026-05', ate: '2026-05' })).toEqual({
      de: '2026-04',
      ate: '2026-04',
    });
  });
});
