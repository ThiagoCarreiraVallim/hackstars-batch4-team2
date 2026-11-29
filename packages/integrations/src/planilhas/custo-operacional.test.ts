import { describe, expect, it } from 'vitest';
import { gerarXlsx } from './__fixtures__/xlsx';
import {
  categoriaDaLinha,
  colunasValores,
  importarCustoOperacional,
  linhaIgnoradaSemAviso,
  secaoDaLinha,
} from './custo-operacional';
import { lerXlsx, type Aba } from './xlsx';

const AREAS = [null, 'ADM', 'Corporativo', 'Negócios Digitais', 'Máquinas', 'Peças', 'Serviços'];

/** Valores inventados (SIMULADO). */
function blocoMes(mes: string, base: number) {
  return [
    [mes],
    AREAS,
    ['COMBUSTÍVEL'],
    ['CARTÃO (Gestão Frota preenche)'],
    ['Gasolina', 100 + base, null, null, null, 200, 'R$ 1.500,00'],
    ['Diesel', null, null, null, null, null, 3000 + base],
    ['Total cartão', 100, 0, 0, 0, 200, 1500],
    ['Outros abastecimentos (Financeiro local preenche)'],
    ['Etanol', null, null, null, null, null, 50],
    ['LOCAÇÃO'],
    ['LOCADORAS CONTRATOS (Gestão Frota preenche)'],
    ['Automóvel', null, null, null, null, null, 18000],
    ['Manutenções/Multas (Localiza)', null, null, null, null, null, 700],
    ['Rastreadores', null, null, null, null, 90, 90],
    ['Outras locações (Financeiro local)'],
    ['Caminhão', null, null, null, null, null, 9999],
    ['Mão-de-obra fixa', 1, 1, 1, 1, 1, 1],
    [],
  ];
}

describe('importarCustoOperacional', () => {
  it('lê o .xlsx sintético: previsto por mês × área × categoria × origem', async () => {
    const arquivo = await gerarXlsx([
      {
        nome: 'Frota',
        linhas: [
          ['CUSTO OPERACIONAL 2026 (SIMULADO)'],
          ...blocoMes('JANEIRO', 0),
          ...blocoMes('Fevereiro', 10),
        ],
      },
    ]);
    const r = importarCustoOperacional(await lerXlsx(arquivo), { ano: 2026 });
    expect(r.erros).toEqual([]);
    expect(r.totalLinhas).toBe(12);
    // por mês: gasolina 3 áreas + diesel + etanol + automóvel + manutenção + rastreador 2
    expect(r.validos).toHaveLength(18);
    const jan = r.validos.filter((v) => v.competencia.getTime() === Date.UTC(2026, 0, 1));
    expect(
      jan.find((v) => v.categoria === 'combustivel_gasolina' && v.area === 'servicos'),
    ).toMatchObject({
      origem: 'cartao_prime',
      previsto: 1500,
      areaNome: 'Serviços',
      aba: 'Frota',
      linha: 6,
    });
    expect(jan.find((v) => v.categoria === 'combustivel_etanol')).toMatchObject({
      origem: 'financeiro_local',
      area: 'servicos',
      previsto: 50,
    });
    expect(jan.filter((v) => v.origem === 'locadora').map((v) => v.categoria)).toEqual([
      'locacao_automovel',
      'locacao_manutencao_multa',
      'rastreador',
      'rastreador',
    ]);
    // "Outras locações" fica fora da frota
    expect(r.validos.some((v) => v.categoria === 'locacao_caminhao')).toBe(false);
    const fev = r.validos.find(
      (v) =>
        v.competencia.getTime() === Date.UTC(2026, 1, 1) && v.categoria === 'combustivel_diesel',
    );
    expect(fev?.previsto).toBe(3010);
  });

  it('cabeçalho mesclado com P R D: P = previsto, R = realizado, D ignorada', async () => {
    const arquivo = await gerarXlsx([
      {
        nome: 'Combustível',
        linhas: [
          ['MARÇO'],
          [null, 'Peças', null, null, 'Serviços', null, null],
          [null, 'P', 'R', 'D', 'P', 'R', 'D'],
          ['CARTÃO (Gestão Frota preenche)'],
          ['Arla', 10, 99, 89, 20, 99, 79],
          ['Óleo e lubrificantes', null, null, null, 30, 1, 1],
        ],
        mesclar: ['B2:D2', 'E2:G2'],
      },
    ]);
    const r = importarCustoOperacional(await lerXlsx(arquivo), { ano: 2026 });
    expect(r.erros).toEqual([]);
    expect(r.validos.map((v) => [v.area, v.categoria, v.previsto, v.realizado])).toEqual([
      ['pecas', 'arla', 10, 99],
      ['servicos', 'arla', 20, 99],
      ['servicos', 'oleo_lubrificantes', 30, 1],
    ]);
    expect(r.validos[0]!.competencia).toEqual(new Date(Date.UTC(2026, 2, 1)));
    expect(r.avisos).toEqual([]);
  });

  it('P R D: só o realizado preenchido grava previsto null; erro cita a coluna P ou R', () => {
    const abas: Aba[] = [
      {
        nome: 'PRD',
        linhas: [
          ['abril'],
          [null, 'ADM', null, null, 'Peças', null, null],
          [null, 'P', 'R', 'D', 'P', 'R', 'D'],
          ['CARTÃO'],
          ['Diesel', null, 40, -40, 5, 'x', 0],
          ['Gasolina', null, 7, null, null, -1, null],
          ['Etanol', null, 8, null, null, null, null],
        ],
      },
    ];
    const r = importarCustoOperacional(abas, { ano: 2026, valores: 'previsto' });
    expect(r.validos.map((v) => [v.categoria, v.area, v.previsto, v.realizado])).toEqual([
      ['combustivel_etanol', 'adm', null, 8],
    ]);
    expect(r.erros.map((e) => [e.linha, e.mensagens])).toEqual([
      [5, ['Peças (R): valor não numérico']],
      [6, ['Peças (R): valor negativo']],
    ]);
  });

  it('sem P R D, valores=realizado grava só o realizado', () => {
    const abas: Aba[] = [
      {
        nome: 'Real',
        linhas: [['MAIO'], AREAS, ['CARTÃO'], ['Gasolina', 10, null, null, null, null, 20]],
      },
    ];
    const r = importarCustoOperacional(abas, { ano: 2026, valores: 'realizado' });
    expect(r.erros).toEqual([]);
    expect(r.validos.map((v) => [v.area, v.previsto, v.realizado])).toEqual([
      ['adm', null, 10],
      ['servicos', null, 20],
    ]);
    const padrao = importarCustoOperacional(abas, { ano: 2026 });
    expect(padrao.validos.map((v) => [v.area, v.previsto, v.realizado])).toEqual([
      ['adm', 10, null],
      ['servicos', 20, null],
    ]);
  });

  it('manutenção da frota: seção MANUTENÇÃO e "Outros abastecimentos"; predial ignorada', () => {
    const abas: Aba[] = [
      {
        nome: 'Manut',
        linhas: [
          ['JUNHO'],
          [null, 'Diretoria', 'Serviços'],
          ['Outros abastecimentos (Financeiro local preenche)'],
          ['Manutenção de veículos', 100, null],
          ['MANUTENÇÃO'],
          ['Manutenção frota própria', null, 300],
          ['Manutenção predial', 50, 50],
          ['Total manutenção', 400, 400],
          ['Gasolina', 1, 1],
          ['LOCADORAS CONTRATOS'],
          ['Manutenção oficina', 1, null],
          ['CARTÃO'],
          ['Manutenção de veículos', 1, null],
        ],
      },
    ];
    const r = importarCustoOperacional(abas, { ano: 2026 });
    expect(r.validos.map((v) => [v.linha, v.area, v.categoria, v.origem, v.previsto])).toEqual([
      [4, 'adm', 'manutencao_frota', 'financeiro_local', 100],
      [6, 'servicos', 'manutencao_frota', 'financeiro_local', 300],
    ]);
    expect(r.erros.map((e) => [e.linha, e.mensagens])).toEqual([
      [9, ['"gasolina" não pertence à seção manutencao']],
      [11, ['"manutencao oficina" não pertence à seção locadora']],
      [13, ['"manutencao de veiculos" não pertence à seção cartao_prime']],
    ]);
    expect(r.avisos).toEqual([]);
  });

  it('coluna de área e linha desconhecidas viram aviso, não erro', () => {
    const abas: Aba[] = [
      {
        nome: 'Avisos',
        linhas: [
          ['JULHO'],
          ['Descrição', 'ADM', 'Marketing', 'Serviços', 'Total', null, 'P'],
          ['CARTÃO'],
          ['Gasolina', 1, 999, 2],
          ['Pedágio', 5, 5, 5],
          ['Mão de obra', 1, 1, 1],
          ['Outras locações (Financeiro local)'],
          ['Aluguel de sala', 1, 1, 1],
          ['AGOSTO'],
          [null, 'ADM', 'Marketing', 'Serviços'],
          ['LOCAÇÃO'],
          ['Algo fora de seção', 1],
        ],
      },
    ];
    const r = importarCustoOperacional(abas, { ano: 2026 });
    expect(r.erros).toEqual([]);
    expect(r.validos.map((v) => [v.area, v.previsto])).toEqual([
      ['adm', 1],
      ['servicos', 2],
    ]);
    expect(r.avisos).toEqual([
      'coluna ignorada: "Marketing" (aba Avisos)',
      'coluna ignorada: "Total" (aba Avisos)',
      'linha ignorada: "Pedágio" (aba Avisos, linha 5)',
    ]);
  });

  it('colunasValores devolve as colunas de P e de R por área', () => {
    const areas = new Map([
      [1, 'adm'],
      [4, 'pecas'],
    ]);
    const r = colunasValores([null, 'P', 'R', 'D', 'P', 'R', 'D'], areas);
    expect(r).toEqual({
      previsto: new Map([
        [1, 'adm'],
        [4, 'pecas'],
      ]),
      realizado: new Map([
        [2, 'adm'],
        [5, 'pecas'],
      ]),
    });
    expect(colunasValores(['Gasolina', 1, 2], areas)).toBeNull();
    expect(colunasValores(['D', 'D'], areas)).toBeNull();
  });

  it('erros: fora de bloco, seção errada, valor inválido ou negativo, linha repetida', () => {
    const abas: Aba[] = [
      {
        nome: 'Ruim',
        linhas: [
          ['Gasolina', 1],
          ['abr'],
          AREAS,
          ['LOCADORAS CONTRATOS'],
          ['Diesel', 1],
          ['CARTÃO'],
          ['Gasolina', 'muito', -5],
          ['Diesel', 10],
          ['Diesel', 10],
        ],
      },
    ];
    const r = importarCustoOperacional(abas, { ano: 2026 });
    expect(r.validos.map((v) => [v.area, v.categoria])).toEqual([['adm', 'combustivel_diesel']]);
    expect(r.erros.map((e) => [e.linha, e.mensagens])).toEqual([
      [
        1,
        [
          'linha "Gasolina" fora de um bloco de mês, áreas e seção (cartão, outros abastecimentos, locadoras, manutenção)',
        ],
      ],
      [5, ['"diesel" não pertence à seção locadora']],
      [7, ['ADM: valor não numérico', 'Corporativo: valor negativo']],
      [9, ['ADM: linha repetida (já em Ruim, linha 8)']],
    ]);
  });

  it('rótulos de seção e categoria', () => {
    expect(secaoDaLinha('combustivel')).toBeNull();
    expect(secaoDaLinha('mao-de-obra fixa')).toBeUndefined();
    expect(categoriaDaLinha('caminhao')).toBe('locacao_caminhao');
    expect(categoriaDaLinha('manutencao')).toBeNull();
    expect(categoriaDaLinha('total')).toBeNull();
    expect(secaoDaLinha('manutencao')).toBe('financeiro_local');
    expect(categoriaDaLinha('manutencao de veiculos')).toBe('manutencao_frota');
    expect(categoriaDaLinha('manutencao frota propria')).toBe('manutencao_frota');
    expect(categoriaDaLinha('manutencao predial')).toBeNull();
    expect(categoriaDaLinha('manutencao predial da oficina')).toBeNull();
    expect(categoriaDaLinha('manutencoes/multas (localiza)')).toBe('locacao_manutencao_multa');
    expect(categoriaDaLinha('manutencao veiculos e multas')).toBe('locacao_manutencao_multa');
    expect(linhaIgnoradaSemAviso('total cartao')).toBe(true);
    expect(linhaIgnoradaSemAviso('mao-de-obra fixa')).toBe(true);
    expect(linhaIgnoradaSemAviso('manutencao predial')).toBe(true);
    expect(linhaIgnoradaSemAviso('pedagio')).toBe(false);
  });
});
