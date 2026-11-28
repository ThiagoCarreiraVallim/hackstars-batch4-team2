import { describe, expect, it } from 'vitest';
import { gerarXlsx } from './__fixtures__/xlsx';
import { categoriaDaLinha, importarCustoOperacional, secaoDaLinha } from './custo-operacional';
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

  it('cabeçalho mesclado com P R D usa só a coluna P', async () => {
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
    expect(r.validos.map((v) => [v.area, v.categoria, v.previsto])).toEqual([
      ['pecas', 'arla', 10],
      ['servicos', 'arla', 20],
      ['servicos', 'oleo_lubrificantes', 30],
    ]);
    expect(r.validos[0]!.competencia).toEqual(new Date(Date.UTC(2026, 2, 1)));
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
          'linha "Gasolina" fora de um bloco de mês, áreas e seção (cartão, outros abastecimentos, locadoras)',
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
  });
});
