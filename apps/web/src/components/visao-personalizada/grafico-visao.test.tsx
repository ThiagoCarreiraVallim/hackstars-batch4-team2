import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { configTeste, dadosTeste } from '@/lib/visao-personalizada/__fixtures__/dados';
import type { ConfigVisao } from '@/lib/visao-personalizada/config';
import { dadosDoGrafico } from '@/lib/visao-personalizada/graficos';
import { montarPivo } from '@/lib/visao-personalizada/pivo';
import { GraficoVisao } from './grafico-visao';

// recharts avisa no console quando mede 0 px no servidor; não é erro do componente
let warn: ReturnType<typeof vi.spyOn>;
beforeAll(() => {
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterAll(() => warn.mockRestore());

function html(mudancas: Partial<ConfigVisao>) {
  const c = configTeste(mudancas);
  const d = dadosTeste(c);
  return renderToStaticMarkup(
    <GraficoVisao
      grafico={dadosDoGrafico(montarPivo(d, c), c, d)}
      formato="moeda"
      rotulo="Visão"
      formatarValor={(v) => `R$ ${Math.round(v)}`}
    />,
  );
}

describe('GraficoVisao', () => {
  it('os 5 tipos renderizam com a fixture', () => {
    expect(html({ grafico: 'barras' })).toContain('data-slot="chart"');
    expect(html({ grafico: 'barras', linhas: 'cidade' })).toContain('aria-label="Visão"');
    expect(html({ grafico: 'linha' })).toContain('data-slot="chart"');
    const pizza = html({ grafico: 'pizza', linhas: 'categoria', colunas: null });
    expect(pizza).toContain('aria-label="Legenda"');
    expect(pizza).toContain('Combustível');
    expect(pizza).toMatch(/\d+ %/);
    const sep = html({ grafico: 'separados', linhas: 'mes', colunas: 'categoria' });
    expect(sep.match(/data-slot="chart"/g)).toHaveLength(3);
    expect(sep).toContain('aria-label="Visão: Manutenção"');
    expect(html({ grafico: 'tabela' })).toBe('');
  });

  it('linha sem mês mostra o aviso; nota quando corta séries', () => {
    expect(html({ grafico: 'linha', linhas: 'filial' })).toContain(
      'Para ver em linha, escolha Mês nas linhas.',
    );
    expect(
      html({ indicador: 'bloqueios', grafico: 'barras', linhas: 'mes', colunas: 'veiculo' }),
    ).toContain('O gráfico mostra 8 de 10 colunas.');
  });
});
