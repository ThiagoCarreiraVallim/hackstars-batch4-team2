import { describe, expect, it } from 'vitest';
import { configTeste, dadosManuais } from './__fixtures__/dados';
import { BOM, nomeDoCsv, paraCsv, tituloDaVisao } from './csv';
import { montarPivo } from './pivo';

const dados = dadosManuais(
  [
    { mes: '2025-01', categoria: 'combustivel', cidade: 'Cuiabá; MT', v: 1234.5 },
    { mes: '2025-01', categoria: 'manutencao', cidade: 'Sinop', v: 100 },
    { mes: '2025-02', categoria: 'combustivel', cidade: 'Sinop', v: 10.25 },
  ],
  { categoria: { combustivel: 'Combustível', manutencao: 'Manutenção' } },
);

describe('paraCsv', () => {
  it('; como separador, vírgula decimal, BOM, cabeçalho e linha/coluna Total', () => {
    const c = configTeste({ linhas: 'mes', colunas: 'categoria' });
    const csv = paraCsv(montarPivo(dados, c), c, dados);
    expect(csv.startsWith(BOM)).toBe(true);
    expect(csv.slice(1).split('\r\n')).toEqual([
      'Mês \\ Tipo de gasto;Combustível;Manutenção;Total',
      'jan/25;1234,50;100,00;1334,50',
      'fev/25;10,25;0,00;10,25',
      'Total;1244,75;100,00;1344,75',
      '',
    ]);
  });

  it('sem colunas, com aspas onde precisa e bloqueios inteiros', () => {
    const c = configTeste({ linhas: 'cidade', colunas: null });
    const linhas = paraCsv(montarPivo(dados, c), c, dados).slice(1).split('\r\n');
    expect(linhas[0]).toBe('Cidade;Total');
    expect(linhas[1]).toBe('"Cuiabá; MT";1234,50');
    const b = configTeste({ indicador: 'bloqueios', linhas: 'mes', colunas: null });
    expect(paraCsv(montarPivo(dados, b), b, dados).split('\r\n').at(-2)).toBe('Total;1345');
  });

  it('nome do arquivo e título', () => {
    const c = configTeste({ linhas: 'mes', colunas: 'categoria' });
    expect(nomeDoCsv(c)).toBe(
      `visao-gasto-por-mes-e-tipo-de-gasto-${c.periodo.de}-${c.periodo.ate}.csv`,
    );
    expect(nomeDoCsv({ ...c, indicador: 'litros', colunas: null })).toMatch(
      /^visao-litros-por-mes-/,
    );
    expect(tituloDaVisao(c)).toBe('Gasto (R$) por Mês e Tipo de gasto');
    expect(tituloDaVisao({ ...c, colunas: null })).toBe('Gasto (R$) por Mês');
  });
});
