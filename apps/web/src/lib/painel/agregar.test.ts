import { describe, expect, it } from 'vitest';
import { pivotar, ranking, serieMensal, somar, somarPor } from './agregar';

type L = { mes: string | null; k: string | null; v: number };
const linhas: L[] = [
  { mes: '2026-01', k: 'a', v: 10 },
  { mes: '2026-01', k: 'b', v: 5 },
  { mes: '2026-02', k: 'a', v: 1 },
  { mes: '2026-03', k: null, v: 100 },
  { mes: null, k: 'a', v: 2 },
];

describe('agregações', () => {
  it('soma por chave e total', () => {
    expect(
      somarPor(
        linhas,
        (l) => l.k,
        (l) => l.v,
      ),
    ).toEqual(
      new Map([
        ['a', 13],
        ['b', 5],
      ]),
    );
    expect(somar(linhas, (l) => l.v)).toBe(118);
  });

  it('série mensal com zeros e rótulo do mês', () => {
    expect(
      serieMensal(
        linhas,
        ['2026-01', '2026-02'],
        (l) => l.k,
        (l) => l.v,
        ['a', 'b'],
      ),
    ).toEqual([
      { mes: 'jan/26', a: 10, b: 5 },
      { mes: 'fev/26', a: 1, b: 0 },
    ]);
  });

  it('ranking top n', () => {
    expect(
      ranking(
        linhas,
        (l) => (l.k ? { chave: l.k, rotulo: l.k.toUpperCase() } : null),
        (l) => l.v,
        1,
      ),
    ).toEqual([{ chave: 'a', rotulo: 'A', valor: 13 }]);
  });

  it('pivô com totais, top de linhas e corte de colunas', () => {
    const p = pivotar(
      linhas,
      (l) => (l.k ? { chave: l.k, rotulo: l.k } : null),
      (l) => (l.mes ? { chave: l.mes, rotulo: l.mes } : null),
      (l) => l.v,
      { ordemColunas: ['2026-01', '2026-02', '2026-03'], maxColunas: 2 },
    );
    expect(p.colunas.map((c) => c.chave)).toEqual(['2026-01', '2026-02']);
    expect(p.totalColunas).toBe(3);
    expect(p.linhas).toEqual([
      { chave: 'a', rotulo: 'a', valores: { '2026-01': 10, '2026-02': 1 }, total: 11 },
      { chave: 'b', rotulo: 'b', valores: { '2026-01': 5, '2026-02': 0 }, total: 5 },
    ]);
    expect(p.totalPorColuna).toEqual({ '2026-01': 15, '2026-02': 1 });
    expect(p.total).toBe(16);

    const semOrdem = pivotar(
      linhas,
      (l) => (l.mes ? { chave: l.mes, rotulo: l.mes } : null),
      (l) => (l.k ? { chave: l.k, rotulo: l.k } : null),
      (l) => l.v,
      { top: 1, maxColunas: 1 },
    );
    expect(semOrdem.colunas).toEqual([{ chave: 'a', rotulo: 'a' }]);
    expect(semOrdem.totalColunas).toBe(2);
    expect(semOrdem.linhas).toHaveLength(1);
  });
});
