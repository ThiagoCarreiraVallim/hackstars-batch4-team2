// Planilha do relatório (#102): aba "Dados" (cabeçalho com período e recorte + tabela com
// filtro) e aba "Resumo" (KPIs). Dinheiro sai em reais com formato R$, percentual como %.
import type { UnidadeArtefato } from '@frota/domain';
import ExcelJS from 'exceljs';
import { COR, MARCA } from './marca';
import { linhasCabecalho, type Celula, type Relatorio } from './tabela';

const argb = (hex: string) => `FF${hex.slice(1).toUpperCase()}`;

/** Formato numérico do Excel por unidade. */
export const FORMATO_EXCEL: Record<UnidadeArtefato, string> = {
  centavos: '"R$" #,##0.00',
  centavos_por_litro: '"R$" #,##0.000',
  litros: '#,##0.0',
  km: '#,##0',
  km_por_litro: '0.00',
  percentual: '0.0%',
  pontos: '0.0',
  quantidade: '#,##0',
  dias: '#,##0',
};

/** Valor da célula no Excel: centavos → reais e pontos percentuais → fração. */
export function valorExcel(v: Celula | undefined, unidade?: UnidadeArtefato): Celula {
  if (typeof v !== 'number') return v ?? null;
  if (unidade === 'centavos' || unidade === 'centavos_por_litro') return v / 100;
  if (unidade === 'percentual') return v / 100;
  return v;
}

function cabecalho(aba: ExcelJS.Worksheet, r: Relatorio): number {
  const titulo = aba.addRow([`${MARCA} · ${r.titulo}`]);
  titulo.font = { bold: true, size: 14, color: { argb: argb(COR.primaria) } };
  if (r.subtitulo) aba.addRow([r.subtitulo]).font = { italic: true };
  for (const l of linhasCabecalho(r)) aba.addRow([l]).font = { color: { argb: argb(COR.suave) } };
  aba.addRow([]);
  return aba.rowCount;
}

function estiloTitulos(linha: ExcelJS.Row) {
  linha.font = { bold: true, color: { argb: argb(COR.branco) } };
  linha.eachCell((c) => {
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: argb(COR.primaria) } };
  });
}

export async function gerarXlsx(r: Relatorio): Promise<Buffer> {
  const livro = new ExcelJS.Workbook();
  livro.creator = MARCA;
  livro.created = r.geradoEm;
  livro.title = r.titulo;

  const dados = livro.addWorksheet('Dados');
  const { colunas, linhas, totais } = r.tabela;
  const antes = cabecalho(dados, r);
  estiloTitulos(dados.addRow(colunas.map((c) => c.rotulo)));
  const linhaTitulos = antes + 1;
  for (const l of linhas) {
    dados.addRow(colunas.map((c) => valorExcel(l[c.chave], c.unidade)));
  }
  if (totais) {
    dados.addRow(colunas.map((c) => valorExcel(totais[c.chave], c.unidade))).font = { bold: true };
  }
  if (r.tabela.total !== undefined && r.tabela.total > linhas.length) {
    dados.addRow([`Mostrando ${linhas.length} de ${r.tabela.total} registros.`]).font = {
      italic: true,
    };
  }
  colunas.forEach((c, i) => {
    const col = dados.getColumn(i + 1);
    if (c.unidade) col.numFmt = FORMATO_EXCEL[c.unidade];
    const maior = Math.max(
      c.rotulo.length,
      ...linhas.slice(0, 200).map((l) => String(l[c.chave] ?? '').length),
    );
    col.width = Math.min(50, Math.max(10, maior + 2));
  });
  dados.views = [{ state: 'frozen', ySplit: linhaTitulos }];
  if (colunas.length > 0) {
    dados.autoFilter = {
      from: { row: linhaTitulos, column: 1 },
      to: { row: linhaTitulos, column: colunas.length },
    };
  }

  const resumo = livro.addWorksheet('Resumo');
  cabecalho(resumo, r);
  estiloTitulos(resumo.addRow(['Indicador', 'Valor']));
  for (const k of r.kpis) {
    const linha = resumo.addRow([k.rotulo, valorExcel(k.valor, k.unidade)]);
    linha.getCell(2).numFmt = FORMATO_EXCEL[k.unidade];
  }
  resumo.getColumn(1).width = 40;
  resumo.getColumn(2).width = 22;

  return Buffer.from(await livro.xlsx.writeBuffer());
}
