import { describe, expect, it } from 'vitest';
import { configTeste, dadosManuais, dadosTeste } from './__fixtures__/dados';
import { MSG_LINHA_EXIGE_MES } from './config';
import { corDaSerie, dadosDoGrafico } from './graficos';
import { montarPivo } from './pivo';

function grafico(mudancas: Parameters<typeof configTeste>[0], tudo = false) {
  const c = configTeste(mudancas);
  const d = dadosTeste(c, tudo);
  return dadosDoGrafico(montarPivo(d, c), c, d);
}

describe('dadosDoGrafico', () => {
  it('barras com mês: verticais, uma série por coluna com a paleta fixa dos tipos de gasto', () => {
    const g = grafico({ grafico: 'barras', linhas: 'mes', colunas: 'categoria' });
    expect(g.tipo).toBe('barras');
    if (g.tipo !== 'barras') return;
    expect(g.series).toEqual(['s0', 's1', 's2']);
    expect(g.dados).toHaveLength(12);
    expect(g.dados[0]).toHaveProperty('rotulo', 'mar/25');
    const cores = Object.values(g.config).map((s) => s.color);
    expect(cores.sort()).toEqual(['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)']);
  });

  it('barras sem mês: horizontais pelo total da linha', () => {
    const g = grafico({ grafico: 'barras', linhas: 'filial', colunas: 'categoria' });
    expect(g.tipo).toBe('horizontais');
    if (g.tipo !== 'horizontais') return;
    expect(g.dados).toHaveLength(6);
    expect(Number(g.dados[0]!.s0)).toBeGreaterThanOrEqual(Number(g.dados[1]!.s0));
  });

  it('barras verticais: no máximo 8 séries, com nota', () => {
    const g = grafico({
      indicador: 'bloqueios',
      grafico: 'barras',
      linhas: 'mes',
      colunas: 'veiculo',
    });
    expect(g.tipo === 'barras' && g.series).toHaveLength(8);
    expect(g.tipo === 'barras' && g.nota).toBe('O gráfico mostra 8 de 10 colunas.');
  });

  it('linha exige mês nas linhas', () => {
    expect(grafico({ grafico: 'linha', linhas: 'cidade' })).toEqual({
      tipo: 'aviso',
      mensagem: MSG_LINHA_EXIGE_MES,
    });
    const g = grafico({ grafico: 'linha', linhas: 'mes', colunas: null });
    expect(g.tipo === 'linha' && g.series).toEqual(['s0']);
  });

  it('pizza: só as 8 maiores linhas pelo total', () => {
    const g = grafico({
      indicador: 'bloqueios',
      grafico: 'pizza',
      linhas: 'veiculo',
      colunas: null,
    });
    expect(g.tipo).toBe('pizza');
    if (g.tipo !== 'pizza') return;
    expect(g.legenda).toHaveLength(8);
    expect(g.nota).toMatch(/8 de 10/);
    const valores = g.legenda.map((f) => f.valor);
    expect(valores).toEqual([...valores].sort((a, b) => b - a));
    expect(g.total).toBe(valores.reduce((a, b) => a + b, 0));
  });

  it('separados: um gráfico por coluna, no máximo 9; sem coluna cai para barras', () => {
    const g = grafico({
      indicador: 'bloqueios',
      grafico: 'separados',
      linhas: 'mes',
      colunas: 'veiculo',
    });
    expect(g.tipo).toBe('separados');
    if (g.tipo !== 'separados') return;
    expect(g.graficos).toHaveLength(9);
    expect(g.graficos[0]!.titulo).toMatch(/^SIM1A/);
    expect(g.nota).toBe('O gráfico mostra 9 de 10 colunas.');
    expect(grafico({ grafico: 'separados', linhas: 'mes', colunas: null }).tipo).toBe('barras');
  });

  it('tabela ou sem dados: nenhum gráfico', () => {
    expect(grafico({ grafico: 'tabela' })).toEqual({ tipo: 'nenhum' });
    const d = dadosManuais([]);
    const c = configTeste();
    expect(dadosDoGrafico(montarPivo(d, c), c, d)).toEqual({ tipo: 'nenhum' });
  });

  it('cores: combustíveis fixos, o resto em sequência', () => {
    expect(corDaSerie('combustivel', 'diesel', 0)).toBe('var(--chart-6)');
    expect(corDaSerie('combustivel', 'etanol', 0)).toBe('var(--chart-4)');
    expect(corDaSerie('combustivel', 'gasolina', 0)).toBe('var(--chart-5)');
    expect(corDaSerie('filial', 'x', 7)).toBe('var(--chart-2)');
    expect(corDaSerie(null, 'x', 0)).toBe('var(--chart-1)');
  });
});
