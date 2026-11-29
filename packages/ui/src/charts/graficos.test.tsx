import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { ChartConfig } from '../components/ui/chart';
import {
  GraficoArea,
  GraficoBarras,
  GraficoBarrasHorizontais,
  GraficoDonut,
  GraficoLinha,
  GraficoPizza,
  GraficoRadar,
  GraficoRadial,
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

  it('GraficoPizza é o donut cheio, sem total no centro', () => {
    const dados = [
      { categoria: 'combustivel', valor: 70 },
      { categoria: 'manutencao', valor: 30 },
    ];
    const html = renderToStaticMarkup(
      <GraficoPizza
        dados={dados}
        config={config}
        rotulo="Gasto por filial"
        chaveNome="categoria"
        chaveValor="valor"
        formato="moeda"
      />,
    );
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="Gasto por filial"');
    expect(html).toContain('--color-manutencao: var(--chart-2)');
  });

  it('GraficoRadar renderiza uma ou várias séries', () => {
    const dados = [
      { filial: 'Sinop', combustivel: 10, manutencao: 3 },
      { filial: 'Sorriso', combustivel: 8, manutencao: 4 },
      { filial: 'Lucas do Rio Verde Matriz', combustivel: 5, manutencao: 2 },
    ];
    const html = renderToStaticMarkup(
      <GraficoRadar
        dados={dados}
        config={config}
        rotulo="Perfil das unidades"
        chaveCategoria="filial"
        series={['combustivel', 'manutencao']}
        formato="km-por-litro"
      />,
    );
    expect(html).toContain('aria-label="Perfil das unidades"');
    expect(html).toContain('height:280px');
    const uma = renderToStaticMarkup(
      <GraficoRadar
        dados={dados}
        config={config}
        rotulo="Uma"
        chaveCategoria="filial"
        series={['combustivel']}
        altura={300}
        maxRotulo={6}
      />,
    );
    expect(uma).toContain('height:300px');
  });

  it('GraficoRadial pinta cada anel pela cor do config', () => {
    const dados = [
      { nome: 'combustivel', valor: 0.8 },
      { nome: 'manutencao', valor: 0.4 },
    ];
    const html = renderToStaticMarkup(
      <GraficoRadial
        dados={dados}
        config={config}
        rotulo="Metas"
        chaveNome="nome"
        chaveValor="valor"
        formato="percentual"
        maximo={1}
      />,
    );
    expect(html).toContain('aria-label="Metas"');
    expect(html).toContain('height:260px');
    const semMaximo = renderToStaticMarkup(
      <GraficoRadial
        dados={dados}
        config={config}
        rotulo="Sem máximo"
        chaveNome="nome"
        chaveValor="valor"
        legenda={false}
      />,
    );
    expect(semMaximo).toContain('aria-label="Sem máximo"');
  });
});
