import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import { RELATORIO } from '../../__fixtures__/relatorio';
import { FORMATO_EXCEL, gerarXlsx, valorExcel } from './xlsx';

async function abrir(buffer: Buffer) {
  const livro = new ExcelJS.Workbook();
  await livro.xlsx.load(buffer as unknown as ArrayBuffer);
  return livro;
}

describe('gerarXlsx', () => {
  it('aba de dados com cabeçalho, títulos, linhas em reais e totais; aba de resumo', async () => {
    const buffer = await gerarXlsx(RELATORIO);
    // XLSX é um zip
    expect(buffer.subarray(0, 2).toString()).toBe('PK');
    const livro = await abrir(buffer);
    expect(livro.worksheets.map((w) => w.name)).toEqual(['Dados', 'Resumo']);

    const dados = livro.getWorksheet('Dados')!;
    const coluna1 = (n: number) => dados.getRow(n).getCell(1).value;
    expect(coluna1(1)).toBe('FrotAI · Relatório de gastos');
    expect(coluna1(2)).toBe('Gastos da frota');
    expect(coluna1(3)).toBe('Período: 10/2026');
    expect(coluna1(4)).toBe('Recorte: Unidade AM Sinop');
    expect(String(coluna1(5))).toContain('Gerado em 20/11/2026 11:00 (Cuiabá)');
    expect(coluna1(6)).toBe('Atenção: parte dos números vem de dados simulados.');
    const titulos = dados.getRow(8);
    expect([1, 2, 3].map((c) => titulos.getCell(c).value)).toEqual([
      'Grupo',
      'Combustível',
      'Litros',
    ]);
    expect(dados.getRow(9).getCell(2).value).toBe(3000);
    expect(dados.getRow(9).getCell(2).numFmt).toBe(FORMATO_EXCEL.centavos);
    expect(dados.getRow(10).getCell(3).value).toBeNull();
    expect(dados.getRow(11).getCell(1).value).toBe('Total');
    expect(dados.getRow(11).getCell(2).value).toBe(4501.5);
    expect(dados.getRow(12).getCell(1).value).toBe('Mostrando 2 de 3 registros.');
    expect(dados.views[0]).toMatchObject({ state: 'frozen', ySplit: 8 });

    const resumo = livro.getWorksheet('Resumo')!;
    const linhas = resumo.getSheetValues().filter(Boolean) as unknown[][];
    const valores = linhas.map((l) => l.slice(1, 3));
    expect(valores).toContainEqual(['Indicador', 'Valor']);
    expect(valores).toContainEqual(['Total', 4501.5]);
    expect(valores).toContainEqual(['Economia (%)', 0.125]);
  });

  it('relatório sem período, subtítulo, totais nem colunas', async () => {
    const livro = await abrir(
      await gerarXlsx({
        ...RELATORIO,
        subtitulo: undefined,
        periodo: undefined,
        simulado: false,
        kpis: [],
        tabela: { colunas: [], linhas: [] },
      }),
    );
    expect(livro.getWorksheet('Dados')!.getRow(1).getCell(1).value).toBe(
      'FrotAI · Relatório de gastos',
    );
    expect(livro.getWorksheet('Dados')!.getRow(2).getCell(1).value).toBe(
      'Recorte: Unidade AM Sinop',
    );
  });

  it('valorExcel: centavos viram reais e percentual vira fração', () => {
    expect(valorExcel(12345, 'centavos')).toBe(123.45);
    expect(valorExcel(589, 'centavos_por_litro')).toBe(5.89);
    expect(valorExcel(12.5, 'percentual')).toBe(0.125);
    expect(valorExcel(10, 'km')).toBe(10);
    expect(valorExcel('x', 'centavos')).toBe('x');
    expect(valorExcel(undefined)).toBeNull();
  });
});
