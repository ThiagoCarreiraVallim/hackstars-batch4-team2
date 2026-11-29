// PDF de uma página (A4 deitado) com a marca FrotAI: faixa do título, até 4 KPIs e a tabela.
// O que não cabe na página fica de fora com o aviso "mostrando N de M" (a planilha traz tudo).
import PDFDocument from 'pdfkit';

import { COR, MARCA, fontes } from './marca';
import { formatarValor, linhasCabecalho, type Celula, type Coluna, type Relatorio } from './tabela';

const LARGURA = 841.89;
const ALTURA = 595.28;
const MARGEM = 36;
const RODAPE = ALTURA - 28;
const LINHA = 16;
const MAX_COLUNAS = 9;
const MAX_KPIS = 4;

type Doc = InstanceType<typeof PDFDocument>;

/** Larguras proporcionais ao texto mais longo de cada coluna (mín. 50 pt). */
export function largurasColunas(
  colunas: Coluna[],
  textos: string[][],
  disponivel: number,
): number[] {
  const pesos = colunas.map((c, i) =>
    Math.min(40, Math.max(6, c.rotulo.length, ...textos.map((t) => t[i]?.length ?? 0))),
  );
  const soma = pesos.reduce((a, b) => a + b, 0) || 1;
  const brutas = pesos.map((p) => (p / soma) * disponivel);
  const minimo = Math.min(50, disponivel / Math.max(1, colunas.length));
  const ajustadas = brutas.map((w) => Math.max(minimo, w));
  const fator = disponivel / ajustadas.reduce((a, b) => a + b, 0);
  return ajustadas.map((w) => w * fator);
}

function texto(doc: Doc, t: string, x: number, y: number, largura: number, alinhar = 'left') {
  doc.text(t, x, y, {
    width: largura,
    height: LINHA,
    lineBreak: false,
    ellipsis: true,
    align: alinhar as 'left' | 'right',
  });
}

const celulaTexto = (v: Celula | undefined, c: Coluna) => formatarValor(v ?? null, c.unidade);

export interface OpcoesPdf {
  /** false só nos testes (texto legível no arquivo). */
  comprimir?: boolean;
}

export function gerarPdf(r: Relatorio, opcoes: OpcoesPdf = {}): Promise<Buffer> {
  const f = fontes();
  const doc = new PDFDocument({
    size: 'A4',
    layout: 'landscape',
    margin: 0,
    compress: opcoes.comprimir ?? true,
    info: { Title: r.titulo, Author: MARCA, Creator: MARCA },
  });
  doc.registerFont('Inter', f.regular);
  doc.registerFont('Inter-Bold', f.negrito);
  const partes: Buffer[] = [];
  doc.on('data', (p: Buffer) => partes.push(p));
  const fim = new Promise<Buffer>((ok, erro) => {
    doc.on('end', () => ok(Buffer.concat(partes)));
    doc.on('error', erro);
  });

  // faixa da marca
  doc.rect(0, 0, LARGURA, 64).fill(COR.primaria);
  doc.font('Inter-Bold').fontSize(11).fillColor(COR.branco);
  texto(doc, MARCA, MARGEM, 14, 200);
  doc.fontSize(18);
  texto(doc, r.titulo, MARGEM, 32, LARGURA - 2 * MARGEM);

  let y = 76;
  doc.font('Inter').fontSize(9).fillColor(COR.suave);
  for (const l of [...(r.subtitulo ? [r.subtitulo] : []), ...linhasCabecalho(r)]) {
    texto(doc, l, MARGEM, y, LARGURA - 2 * MARGEM);
    y += 13;
  }

  // KPIs
  const kpis = r.kpis.slice(0, MAX_KPIS);
  if (kpis.length) {
    y += 6;
    const espaco = 12;
    const largura = (LARGURA - 2 * MARGEM - espaco * (MAX_KPIS - 1)) / MAX_KPIS;
    kpis.forEach((k, i) => {
      const x = MARGEM + i * (largura + espaco);
      doc.roundedRect(x, y, largura, 50, 8).fill(COR.primariaSuave);
      doc.font('Inter').fontSize(8).fillColor(COR.suave);
      texto(doc, k.rotulo, x + 10, y + 8, largura - 20);
      doc.font('Inter-Bold').fontSize(15).fillColor(COR.tinta);
      texto(doc, formatarValor(k.valor, k.unidade), x + 10, y + 24, largura - 20);
    });
    y += 64;
  }

  // tabela
  const colunas = r.tabela.colunas.slice(0, MAX_COLUNAS);
  const linhas = r.tabela.linhas;
  const disponivel = LARGURA - 2 * MARGEM;
  const textos = linhas.slice(0, 100).map((l) => colunas.map((c) => celulaTexto(l[c.chave], c)));
  const larguras = largurasColunas(colunas, textos, disponivel);
  const xs = larguras.map((_, i) => MARGEM + larguras.slice(0, i).reduce((a, b) => a + b, 0));
  const direita = (c: Coluna) => Boolean(c.unidade);
  const desenharLinha = (valores: string[], negrito = false) => {
    doc.font(negrito ? 'Inter-Bold' : 'Inter').fontSize(8.5);
    colunas.forEach((c, i) =>
      texto(
        doc,
        valores[i] ?? '',
        xs[i]! + 4,
        y + 4,
        larguras[i]! - 8,
        direita(c) ? 'right' : 'left',
      ),
    );
    y += LINHA;
  };

  doc.rect(MARGEM, y, disponivel, LINHA + 2).fill(COR.tinta);
  doc.fillColor(COR.branco);
  desenharLinha(
    colunas.map((c) => c.rotulo),
    true,
  );
  y += 2;
  const reservaTotais = r.tabela.totais ? LINHA + 4 : 0;
  const limite = RODAPE - 22 - reservaTotais;
  let mostradas = 0;
  for (const l of linhas) {
    if (y + LINHA > limite) break;
    if (mostradas % 2 === 1) doc.rect(MARGEM, y, disponivel, LINHA).fill(COR.fundoSuave);
    doc.fillColor(COR.tinta);
    desenharLinha(colunas.map((c) => celulaTexto(l[c.chave], c)));
    mostradas++;
  }
  if (!linhas.length) {
    doc.font('Inter').fontSize(9).fillColor(COR.suave);
    texto(doc, 'Nenhum registro com esses filtros.', MARGEM + 4, y + 4, disponivel);
    y += LINHA;
  }
  if (r.tabela.totais) {
    const totais = r.tabela.totais;
    doc.rect(MARGEM, y + 2, disponivel, 0.8).fill(COR.borda);
    y += 4;
    doc.fillColor(COR.tinta);
    desenharLinha(
      colunas.map((c) => (totais[c.chave] === undefined ? '' : celulaTexto(totais[c.chave], c))),
      true,
    );
  }
  const total = Math.max(r.tabela.total ?? 0, linhas.length);
  const avisos = [
    ...(mostradas < total
      ? [`Mostrando ${mostradas} de ${total} registros; a planilha (XLSX) traz todos.`]
      : []),
    ...(r.tabela.colunas.length > MAX_COLUNAS
      ? [`${r.tabela.colunas.length - MAX_COLUNAS} coluna(s) só na planilha.`]
      : []),
  ];
  doc.font('Inter').fontSize(8).fillColor(COR.atencao);
  if (avisos.length) texto(doc, avisos.join(' '), MARGEM, RODAPE - 16, disponivel);

  doc.fontSize(8).fillColor(COR.suave);
  texto(doc, `Fonte: ${r.fonte}`, MARGEM, RODAPE, disponivel / 2);
  doc.end();
  return fim;
}
