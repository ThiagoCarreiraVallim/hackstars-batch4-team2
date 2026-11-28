// Gera .xlsx sintético nos testes (dados inventados; nada das planilhas reais do cliente).
import ExcelJS from 'exceljs';

export type ValorFixture = ExcelJS.CellValue;

export interface AbaFixture {
  nome: string;
  linhas: ValorFixture[][];
  /** Intervalos mesclados, ex.: 'B2:D2'. */
  mesclar?: string[];
}

export async function gerarXlsx(abas: AbaFixture[]): Promise<Uint8Array> {
  const livro = new ExcelJS.Workbook();
  for (const aba of abas) {
    const planilha = livro.addWorksheet(aba.nome);
    aba.linhas.forEach((linha, i) => {
      linha.forEach((valor, j) => {
        if (valor !== null && valor !== undefined) planilha.getCell(i + 1, j + 1).value = valor;
      });
    });
    for (const intervalo of aba.mesclar ?? []) planilha.mergeCells(intervalo);
  }
  return new Uint8Array(await livro.xlsx.writeBuffer());
}

/** Placas, nomes e CNHs inventados (SIMULADO). */
export const RELACAO_SIMULADA: AbaFixture[] = [
  {
    nome: 'Amazônia',
    linhas: [
      ['RELAÇÃO DE VEÍCULOS (SIMULADO)'],
      [],
      ['PLACA', 'FILIAL', 'CONDUTOR', 'CNH', 'VALIDADE', 'TIPO FROTA', 'USO'],
      [
        'TST1A11',
        'Sorriso - Serviços',
        'Fulano de Teste',
        1234567890,
        new Date(Date.UTC(2027, 2, 15)),
        'Locação das Americas',
        null,
      ],
      [
        'TST-2B22',
        'LRV - OFICINA',
        'SEM CONDUTOR FIXO',
        '00000000000',
        0,
        'Trans America',
        'USO COLETIVO',
      ],
      [
        'TST3C33',
        'Sinop - Serviços (SINISTRADO)',
        'Ciclana Simulada',
        '98765432109',
        new Date(Date.UTC(2026, 9, 1)),
        'Propia',
        null,
      ],
      ['TST4D44', 'Marte - Peças', 'Beltrano', '11122233344', 0, 'Nave', null],
      [],
    ],
  },
  {
    nome: 'Tratormáq',
    linhas: [
      ['PLACA', 'FILIAL', 'CONDUTOR', 'CNH', 'VALIDADE', 'TIPO FROTA', 'USO'],
      ['TST5E55', 'Nova Mutum -', 'CONDUTOR DESLIGADO', 0, 0, 'Localiza', 'Moto'],
    ],
  },
];
