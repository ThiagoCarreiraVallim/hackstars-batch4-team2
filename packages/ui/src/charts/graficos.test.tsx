import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { ChartConfig } from '../components/ui/chart';
import {
  GraficoArea,
  GraficoBarras,
  GraficoBarrasHorizontais,
  GraficoDonut,
  GraficoLinha,
} from './graficos';

const config = {
  combustivel: { label: 'Combustível', color: 'var(--chart-1)' },
  manutencao: { label: 'Manutenção', color: 'var(--chart-2)' },
} satisfies ChartConfig;

const meses = [
  { mes: 'Set', combustivel: 41000, manutencao: 12000 },
  { mes: 'Out', combustivel: 43500, manutencao: 9800 },
  { mes: 'Nov', combustivel: 21000, manutencao: 4000 },
];

// recharts avisa no console quando mede 0 px no servidor; não é erro do componente
let warn: ReturnType<typeof vi.spyOn>;
beforeAll(() => {
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterAll(() => warn.mockRestore());

describe('gráficos sobre o ChartContainer', () => {
  it('GraficoBarras usa o ChartContainer com cores do config e nome acessível', () => {
    const html = renderToStaticMarkup(
      <GraficoBarras
        dados={meses}
        config={config}
        rotulo="Custo por mês"
        chaveX="mes"
        series={['combustivel', 'manutencao']}
        formato="moeda"
      />,
    );
    expect(html).toContain('data-slot="chart"');
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="Custo por mês"');
    expect(html).toContain('--color-combustivel: var(--chart-1)');
    expect(html).toContain('height:260px');
    expect(html).not.toContain('mês parcial');
  });

  it('GraficoBarras marca o mês parcial com hachura e nota', () => {
    const html = renderToStaticMarkup(
      <GraficoBarras
        dados={meses}
        config={config}
        rotulo="Custo"
        chaveX="mes"
        series={['combustivel']}
        mesParcial="Nov"
        empilhado
        altura={200}
      />,
    );
    expect(html).toContain('Nov: mês parcial (ainda aberto)');
    expect(html).toContain('height:200px');
  });

  it('GraficoBarrasHorizontais calcula altura pelo número de categorias', () => {
    const html = renderToStaticMarkup(
      <GraficoBarrasHorizontais
        dados={[
          { filial: 'Manaus', combustivel: 10 },
          { filial: 'Belém', combustivel: 8 },
          { filial: 'Porto Velho', combustivel: 5 },
          { filial: 'Macapá', combustivel: 3 },
        ]}
        config={config}
        rotulo="Ranking"
        chaveCategoria="filial"
        series={['combustivel']}
      />,
    );
    expect(html).toContain('aria-label="Ranking"');
    expect(html).toContain('height:200px');
  });

  it('GraficoLinha aceita meta tracejada', () => {
    const html = renderToStaticMarkup(
      <GraficoLinha
        dados={meses}
        config={config}
        rotulo="Km por litro"
        chaveX="mes"
        series={['combustivel']}
        meta={42000}
        rotuloMeta="Orçado"
        formato="moeda"
      />,
    );
    expect(html).toContain('aria-label="Km por litro"');
  });

  it('GraficoArea renderiza com várias séries', () => {
    const html = renderToStaticMarkup(
      <GraficoArea
        dados={meses}
        config={config}
        rotulo="Evolução"
        chaveX="mes"
        series={['combustivel', 'manutencao']}
        empilhado
      />,
    );
    expect(html).toContain('--color-manutencao: var(--chart-2)');
  });

  it('GraficoDonut renderiza com total automático ou informado', () => {
    const dados = [
      { categoria: 'combustivel', valor: 70 },
      { categoria: 'manutencao', valor: 30 },
    ];
    const html = renderToStaticMarkup(
      <GraficoDonut
        dados={dados}
        config={config}
        rotulo="Custo por categoria"
        chaveNome="categoria"
        chaveValor="valor"
        formato="moeda"
      />,
    );
    expect(html).toContain('aria-label="Custo por categoria"');
    expect(html).toContain('height:240px');
    const outro = renderToStaticMarkup(
      <GraficoDonut
        dados={dados}
        config={config}
        rotulo="Mix"
        chaveNome="categoria"
        chaveValor="valor"
        total={100}
        legenda={false}
      />,
    );
    expect(outro).toContain('aria-label="Mix"');
  });
});
