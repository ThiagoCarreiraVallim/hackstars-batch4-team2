// Leitura de .xlsx (exceljs) para uma matriz simples por aba. Os importadores de planilha
// trabalham só com essa matriz: assim a regra de cada layout é testável sem arquivo.
import ExcelJS from 'exceljs';

export type Celula = string | number | boolean | Date | null;

export interface Aba {
  nome: string;
  /** linhas[0] = linha 1 da planilha; colunas[0] = coluna A. */
  linhas: Celula[][];
}

type ValorExcel = ExcelJS.CellValue;

/** Valor "visível" da célula: resultado da fórmula, texto do rich text, texto do link. */
export function valorCelula(valor: ValorExcel): Celula {
  if (valor === null || valor === undefined) return null;
  if (typeof valor === 'string' || typeof valor === 'number' || typeof valor === 'boolean') {
    return valor;
  }
  if (valor instanceof Date) return valor;
  if ('richText' in valor) return valor.richText.map((t) => t.text).join('');
  if ('error' in valor) return null;
  if ('formula' in valor || 'sharedFormula' in valor) {
    const resultado = (valor as { result?: unknown }).result;
    if (
      resultado === undefined ||
      (resultado && typeof resultado === 'object' && 'error' in resultado)
    ) {
      return null;
    }
    return valorCelula(resultado as ValorExcel);
  }
  if ('text' in valor) return valorCelula(valor.text as ValorExcel);
  return null;
}

/** Lê todas as abas. Arquivo que não é .xlsx válido lança erro (a API devolve 400). */
export async function lerXlsx(conteudo: Uint8Array | ArrayBuffer): Promise<Aba[]> {
  const livro = new ExcelJS.Workbook();
  const bytes = conteudo instanceof Uint8Array ? conteudo : new Uint8Array(conteudo);
  // exceljs tipa o load com o Buffer antigo do @types/node
  await livro.xlsx.load(Buffer.from(bytes) as unknown as ExcelJS.Buffer);
  return livro.worksheets.map((planilha) => {
    const linhas: Celula[][] = [];
    const colunas = planilha.columnCount;
    for (let r = 1; r <= planilha.rowCount; r++) {
      const linha = planilha.getRow(r);
      const celulas: Celula[] = [];
      for (let c = 1; c <= colunas; c++) celulas.push(valorCelula(linha.getCell(c).value));
      linhas.push(celulas);
    }
    return { nome: planilha.name, linhas };
  });
}
