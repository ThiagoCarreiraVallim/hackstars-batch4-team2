import type { Artefato } from '@frota/domain';
import { describe, expect, it } from 'vitest';
import {
  formatarValor,
  instanteBr,
  linhasCabecalho,
  periodoTexto,
  protegerRelatorio,
  rotuloData,
  semCpf,
  tabelaDeArtefato,
  type Relatorio,
} from './tabela';

const relatorio = (extra: Partial<Relatorio> = {}): Relatorio => ({
  titulo: 'Relatório de teste',
  recorte: 'Unidade Sinop',
  geradoEm: new Date('2026-11-20T15:00:00Z'),
  fonte: 'FrotAI',
  kpis: [],
  tabela: { colunas: [{ chave: 'a', rotulo: 'A' }], linhas: [] },
  ...extra,
});

describe('formatação', () => {
  it('valores por unidade em pt-BR', () => {
    expect(formatarValor(123456, 'centavos')).toBe('R$ 1.234,56');
    expect(formatarValor(589, 'centavos_por_litro')).toBe('R$ 5,89/L');
    expect(formatarValor(12.34, 'litros')).toBe('12,3 L');
    expect(formatarValor(12000, 'km')).toBe('12.000 km');
    expect(formatarValor(8.5, 'km_por_litro')).toBe('8,50 km/L');
    expect(formatarValor(12.5, 'percentual')).toBe('12,5%');
    expect(formatarValor(80, 'pontos')).toBe('80,0 pontos');
    expect(formatarValor(1, 'dias')).toBe('1 dia');
    expect(formatarValor(3, 'dias')).toBe('3 dias');
    expect(formatarValor(1500, 'quantidade')).toBe('1.500');
    expect(formatarValor(1.5)).toBe('1,50');
    expect(formatarValor(null)).toBe('—');
    expect(formatarValor('')).toBe('—');
    expect(formatarValor(true)).toBe('sim');
    expect(formatarValor(false)).toBe('não');
    expect(formatarValor('texto')).toBe('texto');
  });

  it('datas, período e instante no fuso de Cuiabá', () => {
    expect(rotuloData('2026-10')).toBe('10/2026');
    expect(rotuloData('2026-10-05')).toBe('05/10/2026');
    expect(rotuloData('Sinop')).toBe('Sinop');
    expect(periodoTexto(undefined)).toBeNull();
    expect(periodoTexto({ from: '2026-10', to: '2026-10' })).toBe('10/2026');
    expect(periodoTexto({ from: '2026-08', to: '2026-10' })).toBe('08/2026 a 10/2026');
    expect(instanteBr(new Date('2026-11-20T15:05:00Z'))).toBe('20/11/2026 11:05');
  });

  it('cabeçalho com período, recorte, fonte, simulado e nota', () => {
    const linhas = linhasCabecalho(
      relatorio({ periodo: { from: '2026-10', to: '2026-10' }, simulado: true, nota: 'Obs.' }),
    );
    expect(linhas).toEqual([
      'Período: 10/2026',
      'Recorte: Unidade Sinop',
      'Gerado em 20/11/2026 11:00 (Cuiabá) · Fonte: FrotAI',
      'Atenção: parte dos números vem de dados simulados.',
      'Obs.',
    ]);
    expect(linhasCabecalho(relatorio())[0]).toBe('Recorte: Unidade Sinop');
  });
});

describe('tabelaDeArtefato', () => {
  it('bars com séries vira pivô com total por linha e linha de totais', () => {
    const a: Artefato = {
      kind: 'bars',
      title: 'Gastos',
      unit: 'centavos',
      series: ['Combustível', 'Manutenção'],
      bars: [
        { label: 'Sinop', value: 1000, series: 'Combustível' },
        { label: 'Sinop', value: 500, series: 'Manutenção' },
        { label: 'Sorriso', value: 3000, series: 'Combustível' },
        { label: 'Sinop', value: 1, series: 'Combustível' },
      ],
    };
    const { tabela, kpis } = tabelaDeArtefato(a);
    expect(tabela.colunas.map((c) => c.rotulo)).toEqual([
      'Grupo',
      'Combustível',
      'Manutenção',
      'Total',
    ]);
    expect(tabela.linhas).toEqual([
      { grupo: 'Sorriso', s0: 3000, total: 3000 },
      { grupo: 'Sinop', s0: 1001, s1: 500, total: 1501 },
    ]);
    expect(tabela.totais).toEqual({ grupo: 'Total', s0: 4001, s1: 500, total: 4501 });
    expect(kpis).toEqual([
      { rotulo: 'Total', valor: 4501, unidade: 'centavos' },
      { rotulo: 'Grupos', valor: 2, unidade: 'quantidade' },
    ]);
  });

  it('bars por mês fica em ordem cronológica e sem séries usa a coluna Valor', () => {
    const { tabela } = tabelaDeArtefato({
      kind: 'bars',
      title: 'Bloqueios',
      unit: 'quantidade',
      bars: [
        { label: '2026-10', value: 2 },
        { label: '2026-09', value: 5 },
      ],
    });
    expect(tabela.colunas.map((c) => c.chave)).toEqual(['grupo', 'valor']);
    expect(tabela.linhas).toEqual([
      { grupo: '09/2026', valor: 5 },
      { grupo: '10/2026', valor: 2 },
    ]);
    expect(tabela.totais).toEqual({ grupo: 'Total', valor: 7 });
  });

  it('km/l não soma: sem totais nem KPI de total', () => {
    const { tabela, kpis } = tabelaDeArtefato({
      kind: 'bars',
      title: 'Consumo',
      unit: 'km_por_litro',
      bars: [
        { label: 'A', value: 8 },
        { label: 'B', value: 9 },
      ],
    });
    expect(tabela.totais).toBeUndefined();
    expect(kpis.map((k) => k.rotulo)).toEqual(['Grupos']);
  });

  it('series, metric, list, report, comparison e timeline', () => {
    const series = tabelaDeArtefato({
      kind: 'series',
      title: 'Mês a mês',
      unit: 'centavos',
      points: [
        { x: '2026-09', value: 100 },
        { x: '2026-10', value: null },
      ],
    });
    expect(series.tabela.linhas).toEqual([
      { grupo: '09/2026', valor: 100 },
      { grupo: '10/2026', valor: null },
    ]);
    expect(series.kpis[0]).toEqual({ rotulo: 'Total', valor: 100, unidade: 'centavos' });
    expect(
      tabelaDeArtefato({ kind: 'series', title: 'Nota', unit: 'pontos', points: [] }).kpis,
    ).toEqual([]);

    const metric = tabelaDeArtefato({
      kind: 'metric',
      title: 'Economia',
      value: 12345,
      unit: 'centavos',
      compare: [{ label: 'Economia (%)', value: 3.5, unit: 'percentual' }],
    });
    expect(metric.kpis).toHaveLength(2);
    expect(metric.tabela.linhas).toEqual([
      { indicador: 'Economia', valor: 'R$ 123,45' },
      { indicador: 'Economia (%)', valor: '3,5%' },
    ]);

    const list = tabelaDeArtefato({
      kind: 'list',
      title: 'Checklist',
      items: [
        {
          title: 'ABC1D23',
          subtitle: 'Hilux',
          status: 'pendente',
          fields: [{ label: 'Km', value: 1000, unit: 'km' }],
        },
        { title: 'XYZ9A87', status: 'pendente' },
        { title: 'QWE1R23', status: 'entregue' },
      ],
      total: 5,
    });
    expect(list.tabela.colunas.map((c) => c.rotulo)).toEqual(['Item', 'Detalhe', 'Situação', 'Km']);
    expect(list.tabela.colunas[3]!.unidade).toBe('km');
    expect(list.tabela.linhas[0]).toEqual({
      item: 'ABC1D23',
      detalhe: 'Hilux',
      situacao: 'pendente',
      c0: 1000,
    });
    expect(list.tabela.total).toBe(5);
    expect(list.kpis).toEqual([
      { rotulo: 'Itens', valor: 5, unidade: 'quantidade' },
      { rotulo: 'pendente', valor: 2, unidade: 'quantidade' },
      { rotulo: 'entregue', valor: 1, unidade: 'quantidade' },
    ]);

    const report = tabelaDeArtefato({
      kind: 'report',
      title: 'Chamados',
      columns: [
        { key: 'categoria', label: 'Categoria' },
        { key: 'total', label: 'Total', unit: 'quantidade' },
      ],
      rows: [{ categoria: 'Pneu', total: 2 }],
      totals: { categoria: 'Total', total: 2 },
    });
    expect(report.tabela.linhas).toEqual([{ categoria: 'Pneu', total: 2 }]);
    expect(report.kpis).toEqual([
      { rotulo: 'Linhas', valor: 1, unidade: 'quantidade' },
      { rotulo: 'Total', valor: 2, unidade: 'quantidade' },
    ]);

    const comparison = tabelaDeArtefato({
      kind: 'comparison',
      title: 'A x B',
      unit: 'centavos',
      items: [{ label: 'A', value: 1 }],
    });
    expect(comparison.tabela.linhas).toEqual([{ item: 'A', valor: 1, detalhe: null }]);

    const timeline = tabelaDeArtefato({
      kind: 'timeline',
      title: 'Histórico',
      events: [{ at: '2026-10-01T12:00:00Z', type: 'km', text: 'Km lançado' }],
    });
    expect(timeline.kpis[0]!.valor).toBe(1);
  });

  it('file não vira tabela', () => {
    expect(() =>
      tabelaDeArtefato({
        kind: 'file',
        title: 'x',
        url: 'https://x.test/a',
        name: 'a.pdf',
        mimetype: 'application/pdf',
      }),
    ).toThrow(/não vira tabela/);
  });
});

describe('protegerRelatorio (LGPD)', () => {
  const comPessoais = relatorio({
    titulo: 'Condutor 123.456.789-09',
    subtitulo: 'CPF 12345678909',
    nota: 'ver 123.456.789-09',
    tabela: {
      colunas: [
        { chave: 'nome', rotulo: 'Nome' },
        { chave: 'cpf', rotulo: 'CPF' },
        { chave: 'doc', rotulo: 'CNH' },
        { chave: 'fone', rotulo: 'Telefone' },
        { chave: 'obs', rotulo: 'Observação' },
        { chave: 'ativo', rotulo: 'Ativo' },
      ],
      linhas: [
        {
          nome: 'Ana',
          cpf: '123.456.789-09',
          doc: '12345678901',
          fone: '5566999990001',
          obs: 'cpf 123.456.789-09 informado',
          ativo: true,
        },
      ],
      totais: { nome: 'Total', cpf: '98765432100' },
    },
  });

  it('sem dados_pessoais:ler mascara CPF, CNH e telefone, inclusive em texto solto', () => {
    const r = protegerRelatorio(comPessoais, false);
    expect(r.tabela.linhas[0]).toEqual({
      nome: 'Ana',
      cpf: '***.456.789-**',
      doc: '*******8901',
      fone: '(66) •••••-0001',
      obs: 'cpf ***.456.789-** informado',
      ativo: true,
    });
    expect(r.tabela.totais).toEqual({ nome: 'Total', cpf: '***.654.321-**' });
    expect(r.titulo).toBe('Condutor ***.456.789-**');
    expect(r.subtitulo).toBe('CPF ***.456.789-**');
    expect(r.nota).toBe('ver ***.456.789-**');
    expect(JSON.stringify(r)).not.toMatch(/123\.456\.789-09|12345678909|99999-?0001/);
  });

  it('com dados_pessoais:ler devolve como veio', () => {
    expect(protegerRelatorio(comPessoais, true)).toBe(comPessoais);
  });

  it('relatório sem textos opcionais continua sem eles', () => {
    const r = protegerRelatorio(relatorio(), false);
    expect(r).not.toHaveProperty('subtitulo');
    expect(r).not.toHaveProperty('nota');
    expect(r.tabela.totais).toBeUndefined();
    expect(semCpf('placa ABC1D23')).toBe('placa ABC1D23');
  });
});
