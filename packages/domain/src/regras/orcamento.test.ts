import { describe, expect, it } from 'vitest';
import { agruparOrcamento, totalizarOrcamento } from './orcamento';

describe('totalizarOrcamento', () => {
  it('desvio só contra os meses apurados e % da meta do ano', () => {
    const t = totalizarOrcamento([
      { previsto: 1_000, realizado: 1_100 },
      { previsto: 1_000, realizado: 800 },
      { previsto: 1_000, realizado: null },
    ]);
    expect(t).toEqual({
      previsto: 3_000,
      realizado: 1_900,
      previstoApurado: 2_000,
      desvio: -100,
      percentualMeta: 0.6333,
      percentualApurado: 0.95,
      dentroDaMeta: true,
      linhas: 3,
    });
  });

  it('acima do previsto está fora da meta; previsto zero não divide', () => {
    expect(totalizarOrcamento([{ previsto: 100, realizado: 150.5 }])).toMatchObject({
      desvio: 50.5,
      dentroDaMeta: false,
    });
    expect(totalizarOrcamento([{ previsto: 0, realizado: 10 }]).percentualMeta).toBeNull();
    expect(totalizarOrcamento([]).linhas).toBe(0);
  });
});

describe('agruparOrcamento', () => {
  it('totaliza por chave', () => {
    const grupos = agruparOrcamento(
      [
        { area: 'servicos', previsto: 10, realizado: 12 },
        { area: 'servicos', previsto: 10, realizado: null },
        { area: 'pecas', previsto: 5, realizado: 4 },
      ],
      (l) => l.area,
    );
    expect([...grupos.keys()]).toEqual(['servicos', 'pecas']);
    expect(grupos.get('servicos')).toMatchObject({ previsto: 20, realizado: 12, desvio: 2 });
    expect(grupos.get('pecas')).toMatchObject({ desvio: -1, dentroDaMeta: true });
  });
});
