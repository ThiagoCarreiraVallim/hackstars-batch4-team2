import { describe, expect, it } from 'vitest';
import { EMP_A, FIL_1, dadosFixture } from './__fixtures__/dados';
import {
  cadeia,
  filiaisNoRecorte,
  kpisBloqueiosDetalhe,
  kpisBloqueiosPainel,
  kpisResumo,
} from './kpis';

describe('KPIs do painel', () => {
  it('cadeia: total = soma, variação e % do total', () => {
    const c = cadeia(dadosFixture());
    expect(c.map((e) => [e.id, e.valor])).toEqual([
      ['total', 2000],
      ['combustivel', 1500],
      ['manutencao', 300],
      ['locacao', 200],
    ]);
    expect(c[0]!.variacao.texto).toBe('▲ +43 %');
    expect(c[1]!.variacao.texto).toBe('▲ +50 %');
    expect(c[2]!.variacao.texto).toBe('▼ −25 %');
    expect(c[3]!.variacao.texto).toBe('sem período anterior');
    expect(c[1]!.pctTotal).toBe(0.75);
  });

  it('resumo do v14', () => {
    const k = kpisResumo(dadosFixture());
    expect(k.map((x) => [x.rotulo, x.valor, x.detalhe])).toEqual([
      ['Gasto com combustível', 'R$ 1.500,00', '12 meses'],
      ['Litros', '300 L', 'R$ 5 por litro, em média'],
      ['Abastecimentos', '6', undefined],
      ['Tentativas bloqueadas', '4', '40 % do total de tentativas'],
    ]);
  });

  it('bloqueios: aba do painel e detalhe', () => {
    expect(kpisBloqueiosPainel(dadosFixture()).map((k) => k.valor)).toEqual([
      '4',
      'Média de km/l fora da faixa do veículo',
      '0,3',
    ]);
    const d = kpisBloqueiosDetalhe(dadosFixture(), 2);
    expect(d[0]).toMatchObject({
      valor: '4',
      detalhe: 'menos que no período anterior (6)',
      tom: 'ok',
    });
    expect(d[1]).toMatchObject({ detalhe: '3 ocorrências' });
    expect(d[2]).toMatchObject({ valor: '2', detalhe: '2 filiais no recorte' });
    expect(kpisBloqueiosDetalhe(dadosFixture({ bloqueiosAnterior: 4 }), 0)[0]!.detalhe).toBe(
      'igual ao período anterior (4)',
    );
    expect(kpisBloqueiosDetalhe(dadosFixture({ bloqueiosAnterior: 1 }), 1)[0]!.tom).toBe('critico');
    const vazio = dadosFixture({ bloqueios: { linhas: [] } });
    expect(kpisBloqueiosPainel(vazio)[1]!.valor).toBe('—');
  });

  it('filiais no recorte', () => {
    const d = dadosFixture();
    expect(filiaisNoRecorte(d, { empresa: [] })).toBe(2);
    expect(filiaisNoRecorte(d, { empresa: [EMP_A] })).toBe(1);
    expect(filiaisNoRecorte(d, { empresa: [], filialId: FIL_1 })).toBe(1);
    expect(filiaisNoRecorte(d, { empresa: [], cidade: 'cidade dois' })).toBe(1);
  });
});
