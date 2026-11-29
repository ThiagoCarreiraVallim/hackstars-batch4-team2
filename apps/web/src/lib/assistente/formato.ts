// Números, períodos e CSV dos artefatos do assistente (pt-BR, fuso de Cuiabá). Dinheiro chega
// em centavos inteiros (artefatos.ts); percentual chega em pontos (12,5 = 12,5%).
import type { ArtefatoDe, UnidadeArtefato } from '@frota/domain';
import type { FormatoValor } from '@frota/ui';
import { formatarMoeda } from '../formatar';

const SEM_VALOR = '—';
const limpar = (s: string) => s.replace(/\u00a0/g, ' ');
const decimal = (max: number, min = 0) =>
  new Intl.NumberFormat('pt-BR', { minimumFractionDigits: min, maximumFractionDigits: max });
const ATE_1 = decimal(1);
const ATE_2 = decimal(2);
const UM = decimal(1, 1);

export function formatarUnidade(
  valor: number | null | undefined,
  unidade: UnidadeArtefato | undefined,
): string {
  if (valor === null || valor === undefined || !Number.isFinite(valor)) return SEM_VALOR;
  switch (unidade) {
    case 'centavos':
      return formatarMoeda(valor / 100);
    case 'centavos_por_litro':
      return `${formatarMoeda(valor / 100)}/L`;
    case 'litros':
      return `${ATE_1.format(valor)} L`;
    case 'km':
      return `${decimal(0).format(valor)} km`;
    case 'km_por_litro':
      return `${UM.format(valor)} km/L`;
    case 'percentual':
      return `${ATE_1.format(valor)}%`;
    case 'pontos':
      return `${ATE_1.format(valor)} pts`;
    case 'dias':
      return `${ATE_1.format(valor)} ${Math.abs(valor) === 1 ? 'dia' : 'dias'}`;
    default:
      return limpar(ATE_2.format(valor));
  }
}

/** Variação com sinal ("+12,5%", "-R$ 30,00"). */
export function formatarVariacao(valor: number, unidade: UnidadeArtefato): string {
  const texto = formatarUnidade(Math.abs(valor), unidade);
  if (valor > 0) return `+${texto}`;
  if (valor < 0) return `-${texto}`;
  return texto;
}

/** Valor e formato para os gráficos de @frota/ui (moeda em reais, percentual em fração). */
export function paraGrafico(
  valor: number | null,
  unidade: UnidadeArtefato,
): { valor: number | null; formato: FormatoValor } {
  const formato = FORMATO_GRAFICO[unidade];
  if (valor === null) return { valor, formato };
  if (unidade === 'centavos' || unidade === 'centavos_por_litro')
    return { valor: valor / 100, formato };
  if (unidade === 'percentual') return { valor: valor / 100, formato };
  return { valor, formato };
}

const FORMATO_GRAFICO: Record<UnidadeArtefato, FormatoValor> = {
  centavos: 'moeda',
  centavos_por_litro: 'numero',
  litros: 'litros',
  km: 'km',
  km_por_litro: 'km-por-litro',
  percentual: 'percentual',
  pontos: 'numero',
  quantidade: 'numero',
  dias: 'numero',
};

/** Célula de tabela: unidade da coluna, sim/não e vazio. */
export function formatarCelula(valor: unknown, unidade?: UnidadeArtefato): string {
  if (valor === null || valor === undefined || valor === '') return SEM_VALOR;
  if (typeof valor === 'boolean') return valor ? 'Sim' : 'Não';
  if (typeof valor === 'number') return formatarUnidade(valor, unidade);
  return String(valor);
}

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/** "2026-10" → "out/2026"; "2026-10-05" → "05/10/2026". Fora do formato, como veio. */
export function rotuloData(iso: string): string {
  const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(iso);
  if (!m) return iso;
  const [, ano, mes, dia] = m;
  if (!dia) return `${MESES[Number(mes) - 1] ?? mes}/${ano}`;
  return `${dia}/${mes}/${ano}`;
}

/** "2026-10" → "out/26" (eixo do gráfico). */
export function rotuloMesCurto(iso: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(iso);
  return m ? `${MESES[Number(m[2]) - 1] ?? m[2]}/${m[1]!.slice(2)}` : rotuloData(iso);
}

function ultimoDia(ano: number, mes: number): number {
  return new Date(Date.UTC(ano, mes, 0)).getUTCDate();
}

/** Período do artefato para o rodapé: mês cheio vira "out/2026"; intervalo, "a". */
export function rotuloPeriodo(periodo: { from: string; to: string } | undefined): string | null {
  if (!periodo) return null;
  const { from, to } = periodo;
  const dias = /^(\d{4})-(\d{2})-(\d{2})$/;
  const a = dias.exec(from);
  const b = dias.exec(to);
  if (a && b && a[1] === b[1] && a[2] === b[2] && a[3] === '01') {
    if (Number(b[3]) === ultimoDia(Number(b[1]), Number(b[2]))) return rotuloData(from.slice(0, 7));
  }
  if (from === to) return rotuloData(from);
  return `${rotuloData(from)} a ${rotuloData(to)}`;
}

/** Mês (AAAA-MM) de uma data do período. */
export function mesDe(iso: string | undefined): string | undefined {
  return iso && /^\d{4}-\d{2}/.test(iso) ? iso.slice(0, 7) : undefined;
}

/** 1536 → "1,5 KB". */
export function formatarBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${ATE_1.format(kb)} KB`;
  return `${ATE_1.format(kb / 1024)} MB`;
}

// --- CSV do relatório -----------------------------------------------------------------------

const NUMERO_CSV = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 6, useGrouping: false });

function celulaCsv(valor: unknown, unidade?: UnidadeArtefato): string {
  if (valor === null || valor === undefined) return '';
  if (typeof valor === 'boolean') return valor ? 'Sim' : 'Não';
  if (typeof valor === 'number') {
    const n = unidade === 'centavos' || unidade === 'centavos_por_litro' ? valor / 100 : valor;
    return NUMERO_CSV.format(n);
  }
  return String(valor);
}

function escapar(campo: string): string {
  return /[;"\n\r]/.test(campo) ? `"${campo.replace(/"/g, '""')}"` : campo;
}

/** CSV com `;` e vírgula decimal (abre direto no Excel em pt-BR); dinheiro em reais. */
export function csvDoRelatorio(a: ArtefatoDe<'report'>): string {
  const cabecalho = a.columns.map((c) => c.label);
  const linhas = a.rows.map((r) => a.columns.map((c) => celulaCsv(r[c.key], c.unit)));
  if (a.totals) {
    const totais = a.columns.map((c) => celulaCsv(a.totals![c.key], c.unit));
    if (!totais[0]) totais[0] = 'Total';
    linhas.push(totais);
  }
  return [cabecalho, ...linhas].map((l) => l.map(escapar).join(';')).join('\r\n');
}

/** Nome do arquivo CSV a partir do título ("Gasto por unidade" → "gasto-por-unidade.csv"). */
export function nomeDoCsv(titulo: string): string {
  const base = titulo
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return `${base || 'relatorio'}.csv`;
}
