import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import {
  GraficoSerieTempo,
  chavePreferencia,
  lerPreferencia,
  salvarPreferencia,
  tiposDisponiveis,
} from './grafico-serie-tempo';

const dados = [
  { mes: 'out/26', combustivel: 0.9, manutencao: 0.5 },
  { mes: 'nov/26', combustivel: 1.1, manutencao: null },
];
const series = [
  { chave: 'combustivel', rotulo: 'Combustível', cor: 'var(--chart-1)' },
  { chave: 'manutencao', rotulo: 'Manutenção', cor: 'var(--chart-2)' },
];
const render = (p: Partial<Parameters<typeof GraficoSerieTempo>[0]> = {}) =>
  renderToStaticMarkup(
    <GraficoSerieTempo
      id="g"
      usuario="ana"
      rotulo="Tendência"
      dados={dados}
      series={series}
      formato="percentual"
      {...p}
    />,
  );

describe('GraficoSerieTempo', () => {
  it('seletor "Gráfico"; tabela Mês × séries', () => {
    const html = render({ padrao: 'tabela' });
    expect(html).toContain('Gráfico');
    expect(html).toContain('<th');
    expect(html).toContain('Mês');
    expect(html).toContain('110%');
    expect(html).toContain('—');
  });

  it('separados mostra o último valor de cada série; some com uma série só', () => {
    const html = render({ padrao: 'separados' });
    expect(html).toContain('110%');
    expect(html).toContain('50%');
    expect(tiposDisponiveis(1).map((t) => t.valor)).toEqual(['linhas', 'barras', 'tabela']);
    expect(tiposDisponiveis(2)).toHaveLength(4);
    // com uma série só, "separados" cai para linhas
    expect(render({ padrao: 'separados', series: [series[0]!] })).not.toContain('110%');
  });

  it('linhas e barras renderizam o gráfico com nome acessível', () => {
    expect(render({ padrao: 'linhas', meta: 1 })).toContain('aria-label="Tendência"');
    expect(render({ padrao: 'barras' })).toContain('aria-label="Tendência"');
  });

  it('preferência por usuário e por gráfico, com try/catch', () => {
    const chave = chavePreferencia('ana', 'g');
    expect(chave).toBe('frota:grafico:ana:g');
    const mapa = new Map<string, string>();
    const armazenamento = {
      getItem: (k: string) => mapa.get(k) ?? null,
      setItem: (k: string, v: string) => void mapa.set(k, v),
    };
    salvarPreferencia(chave, 'barras', armazenamento);
    expect(lerPreferencia(chave, armazenamento)).toBe('barras');
    mapa.set(chave, 'pizza');
    expect(lerPreferencia(chave, armazenamento)).toBeNull();
    const quebrado = {
      getItem: vi.fn(() => {
        throw new Error('bloqueado');
      }),
      setItem: vi.fn(() => {
        throw new Error('cota');
      }),
    };
    expect(lerPreferencia(chave, quebrado)).toBeNull();
    expect(() => salvarPreferencia(chave, 'linhas', quebrado)).not.toThrow();
    expect(lerPreferencia(chave)).toBeNull();
  });
});
