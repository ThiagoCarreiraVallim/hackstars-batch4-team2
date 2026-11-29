import { describe, expect, it } from 'vitest';
import { REPORT } from './__fixtures__/chat';
import {
  csvDoRelatorio,
  formatarBytes,
  formatarCelula,
  formatarUnidade,
  formatarVariacao,
  mesDe,
  nomeDoCsv,
  paraGrafico,
  rotuloData,
  rotuloMesCurto,
  rotuloPeriodo,
} from './formato';

describe('formatarUnidade', () => {
  it('formata cada unidade dos artefatos', () => {
    expect(formatarUnidade(1234567, 'centavos')).toBe('R$ 12.345,67');
    expect(formatarUnidade(619, 'centavos_por_litro')).toBe('R$ 6,19/L');
    expect(formatarUnidade(1234.56, 'litros')).toBe('1.234,6 L');
    expect(formatarUnidade(84312, 'km')).toBe('84.312 km');
    expect(formatarUnidade(8.42, 'km_por_litro')).toBe('8,4 km/L');
    expect(formatarUnidade(12.5, 'percentual')).toBe('12,5%');
    expect(formatarUnidade(87.5, 'pontos')).toBe('87,5 pts');
    expect(formatarUnidade(1, 'dias')).toBe('1 dia');
    expect(formatarUnidade(3, 'dias')).toBe('3 dias');
    expect(formatarUnidade(1234.567, 'quantidade')).toBe('1.234,57');
    expect(formatarUnidade(null, 'km')).toBe('—');
    expect(formatarUnidade(Number.NaN, 'km')).toBe('—');
  });

  it('variação com sinal', () => {
    expect(formatarVariacao(12.5, 'percentual')).toBe('+12,5%');
    expect(formatarVariacao(-3000, 'centavos')).toBe('-R$ 30,00');
    expect(formatarVariacao(0, 'km')).toBe('0 km');
  });
});

describe('paraGrafico', () => {
  it('moeda em reais, percentual em fração', () => {
    expect(paraGrafico(12345, 'centavos')).toEqual({ valor: 123.45, formato: 'moeda' });
    expect(paraGrafico(619, 'centavos_por_litro')).toEqual({ valor: 6.19, formato: 'numero' });
    expect(paraGrafico(25, 'percentual')).toEqual({ valor: 0.25, formato: 'percentual' });
    expect(paraGrafico(10, 'km')).toEqual({ valor: 10, formato: 'km' });
    expect(paraGrafico(null, 'litros')).toEqual({ valor: null, formato: 'litros' });
  });
});

describe('formatarCelula', () => {
  it('vazio, sim/não, número com unidade e texto', () => {
    expect(formatarCelula(null)).toBe('—');
    expect(formatarCelula('')).toBe('—');
    expect(formatarCelula(true)).toBe('Sim');
    expect(formatarCelula(false)).toBe('Não');
    expect(formatarCelula(30050, 'centavos')).toBe('R$ 300,50');
    expect(formatarCelula('RQX1A23')).toBe('RQX1A23');
  });
});

describe('datas e períodos', () => {
  it('rótulos de mês e dia', () => {
    expect(rotuloData('2026-10')).toBe('out/2026');
    expect(rotuloData('2026-10-05')).toBe('05/10/2026');
    expect(rotuloData('ontem')).toBe('ontem');
    expect(rotuloMesCurto('2026-01')).toBe('jan/26');
    expect(rotuloMesCurto('2026-01-02')).toBe('02/01/2026');
  });

  it('mês cheio vira o mês; intervalo usa "a"', () => {
    expect(rotuloPeriodo({ from: '2026-10-01', to: '2026-10-31' })).toBe('out/2026');
    expect(rotuloPeriodo({ from: '2026-02-01', to: '2026-02-28' })).toBe('fev/2026');
    expect(rotuloPeriodo({ from: '2026-10-01', to: '2026-10-15' })).toBe('01/10/2026 a 15/10/2026');
    expect(rotuloPeriodo({ from: '2026-10', to: '2026-10' })).toBe('out/2026');
    expect(rotuloPeriodo({ from: '2026-08', to: '2026-10' })).toBe('ago/2026 a out/2026');
    expect(rotuloPeriodo(undefined)).toBeNull();
  });

  it('mês de uma data', () => {
    expect(mesDe('2026-10-31')).toBe('2026-10');
    expect(mesDe('2026-10')).toBe('2026-10');
    expect(mesDe('x')).toBeUndefined();
    expect(mesDe(undefined)).toBeUndefined();
  });

  it('bytes', () => {
    expect(formatarBytes(512)).toBe('512 B');
    expect(formatarBytes(1536)).toBe('1,5 KB');
    expect(formatarBytes(5 * 1024 * 1024)).toBe('5 MB');
  });
});

describe('CSV do relatório', () => {
  it('usa ; e vírgula decimal, dinheiro em reais e a linha de totais', () => {
    expect(csvDoRelatorio(REPORT).split('\r\n')).toEqual([
      'Placa;Litros;Valor',
      'RQX1A23;50,5;300,5',
      'QBX4F21;40;240',
      'Total;90,5;540,5',
    ]);
  });

  it('escapa ; e aspas, e sim/não', () => {
    const csv = csvDoRelatorio({
      kind: 'report',
      title: 'x',
      columns: [
        { key: 'a', label: 'Nome; completo' },
        { key: 'b', label: 'Ativo' },
      ],
      rows: [
        { a: 'Diz "oi"', b: true },
        { a: null, b: false },
      ],
    });
    expect(csv.split('\r\n')).toEqual(['"Nome; completo";Ativo', '"Diz ""oi""";Sim', ';Não']);
  });

  it('nome do arquivo sem acento', () => {
    expect(nomeDoCsv('Gasto por unidade — outubro')).toBe('gasto-por-unidade-outubro.csv');
    expect(nomeDoCsv('Análise')).toBe('analise.csv');
    expect(nomeDoCsv('***')).toBe('relatorio.csv');
  });
});
