import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  configTeste,
  dadosManuais,
  dadosTeste,
} from '@/lib/visao-personalizada/__fixtures__/dados';
import { montarPivo } from '@/lib/visao-personalizada/pivo';
import { ResultadoVisao, textoOrigem } from './resultado-visao';

let warn: ReturnType<typeof vi.spyOn>;
beforeAll(() => {
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterAll(() => warn.mockRestore());

describe('ResultadoVisao', () => {
  it('título, total, exportar, gráfico, tabela e origem, sem etiqueta de simulado', () => {
    const c = configTeste();
    const d = dadosTeste(c);
    const html = renderToStaticMarkup(
      <ResultadoVisao pivo={montarPivo(d, c)} config={c} dados={d} />,
    );
    expect(html).toContain('Gasto (R$) por Mês e Tipo de gasto');
    expect(html).toMatch(/R\$ [\d,]+ mi no total|R\$ \d+ mil no total/);
    expect(html).toContain('Exportar CSV');
    expect(html).toContain('data-slot="chart"');
    expect(html).toContain('data-slot="table"');
    expect(html).toContain('Combustível: Prime · Manutenção: sem planilha · Locação: sem planilha');
    expect(html).not.toContain('simulad');
  });

  it('vazio: "Nenhum dado com estes filtros." e exportar desligado', () => {
    const c = configTeste({ filtros: { categoria: [] } });
    const d = { ...dadosTeste(c), fixture: false };
    const html = renderToStaticMarkup(
      <ResultadoVisao pivo={montarPivo(d, c)} config={c} dados={d} />,
    );
    expect(html).toContain('Nenhum dado com estes filtros.');
    expect(html).toMatch(/disabled=""[^>]*>.*Exportar CSV/);
  });

  it('origem com planilha e bloqueios', () => {
    const d = {
      ...dadosManuais([{ mes: '2025-01', v: 1 }]),
      origem: {
        combustivel: 'prime' as const,
        manutencao: 'planilha' as const,
        locacao: 'planilha' as const,
      },
    };
    const c = configTeste({ colunas: null });
    const html = renderToStaticMarkup(
      <ResultadoVisao pivo={montarPivo(d, c)} config={c} dados={d} />,
    );
    expect(html).not.toContain('simulad');
    expect(textoOrigem({ ...d, fonte: 'bloqueios', origem: null })).toBe('Bloqueios: Prime');
    expect(html).toContain('Manutenção: planilha · Locação: planilha');
    expect(textoOrigem({ ...d, origem: null })).toContain('Manutenção: sem planilha');
  });
});
