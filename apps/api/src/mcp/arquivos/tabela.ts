// Relatório tabular a partir dos artefatos do /mcp (#102). As ferramentas de leitura já
// aplicam o escopo (C4) da pessoa; aqui o artefato vira colunas, linhas, totais e KPIs para o
// XLSX e o PDF, sem conta nova além de somas e contagens do próprio artefato.
import { mascararCelular } from '@frota/auth';
import {
  mascararCnh,
  mascararCpf,
  type Artefato,
  type ArtefatoDe,
  type UnidadeArtefato,
} from '@frota/domain';
import { mesBr, numero, reais } from '../ferramenta';

export type Celula = string | number | boolean | null;

export interface Coluna {
  chave: string;
  rotulo: string;
  unidade?: UnidadeArtefato;
}

export interface Kpi {
  rotulo: string;
  valor: number | null;
  unidade: UnidadeArtefato;
}

export interface Tabela {
  colunas: Coluna[];
  linhas: Record<string, Celula>[];
  totais?: Record<string, Celula>;
  /** Total de registros antes de algum corte da ferramenta. */
  total?: number;
}

export interface Relatorio {
  titulo: string;
  subtitulo?: string;
  periodo?: { from: string; to: string };
  /** Área coberta, em pt-BR (ex.: "Unidade Sinop" ou "Toda a frota"). */
  recorte: string;
  geradoEm: Date;
  fonte: string;
  simulado?: boolean;
  nota?: string;
  kpis: Kpi[];
  tabela: Tabela;
}

/** Unidades em que somar linhas faz sentido (km/l e percentual não somam). */
const SOMAVEIS: ReadonlySet<UnidadeArtefato> = new Set([
  'centavos',
  'litros',
  'km',
  'quantidade',
  'dias',
]);

const MES = /^\d{4}-(0[1-9]|1[0-2])$/;
const DIA = /^\d{4}-\d{2}-\d{2}$/;

/** "2026-10" → "10/2026"; "2026-10-05" → "05/10/2026"; o resto como veio. */
export function rotuloData(valor: string): string {
  if (MES.test(valor)) return mesBr(valor);
  if (DIA.test(valor)) return `${valor.slice(8, 10)}/${valor.slice(5, 7)}/${valor.slice(0, 4)}`;
  return valor;
}

/** Período legível: "10/2026" ou "08/2026 a 10/2026". */
export function periodoTexto(p: { from: string; to: string } | undefined): string | null {
  if (!p) return null;
  const de = rotuloData(p.from);
  const ate = rotuloData(p.to);
  return de === ate ? de : `${de} a ${ate}`;
}

/** "29/11/2026 08:15" no fuso de Cuiabá (UTC-4, sem horário de verão). */
export function instanteBr(d: Date): string {
  const c = new Date(d.getTime() - 4 * 3_600_000).toISOString();
  return `${c.slice(8, 10)}/${c.slice(5, 7)}/${c.slice(0, 4)} ${c.slice(11, 16)}`;
}

/** Linhas do cabeçalho, iguais no XLSX e no PDF. */
export function linhasCabecalho(r: Relatorio): string[] {
  const periodo = periodoTexto(r.periodo);
  return [
    ...(periodo ? [`Período: ${periodo}`] : []),
    `Recorte: ${r.recorte}`,
    `Gerado em ${instanteBr(r.geradoEm)} (Cuiabá) · Fonte: ${r.fonte}`,
    ...(r.simulado ? ['Atenção: parte dos números vem de dados simulados.'] : []),
    ...(r.nota ? [r.nota] : []),
  ];
}

/** Valor com unidade em pt-BR (moeda em centavos → R$). */
export function formatarValor(valor: Celula | undefined, unidade?: UnidadeArtefato): string {
  if (valor === null || valor === undefined || valor === '') return '—';
  if (typeof valor === 'boolean') return valor ? 'sim' : 'não';
  if (typeof valor === 'string') return valor;
  switch (unidade) {
    case 'centavos':
      return reais(valor);
    case 'centavos_por_litro':
      return `${reais(valor)}/L`;
    case 'litros':
      return `${numero(valor, 1)} L`;
    case 'km':
      return `${numero(valor)} km`;
    case 'km_por_litro':
      return `${numero(valor, 2)} km/L`;
    case 'percentual':
      return `${numero(valor, 1)}%`;
    case 'pontos':
      return `${numero(valor, 1)} pontos`;
    case 'dias':
      return valor === 1 ? '1 dia' : `${numero(valor)} dias`;
    default:
      return Number.isInteger(valor) ? numero(valor) : numero(valor, 2);
  }
}

const somar = (valores: Celula[]) =>
  valores.reduce<number>((s, v) => s + (typeof v === 'number' ? v : 0), 0);

/** Barras ou pontos, uma linha por rótulo e uma coluna por série (com total se somar). */
function pivotar(
  itens: { rotulo: string; valor: number | null; serie?: string }[],
  unidade: UnidadeArtefato,
  rotuloGrupo: string,
  ordemSeries: string[] | undefined,
): Tabela {
  const series = [
    ...new Set([...(ordemSeries ?? []), ...itens.map((i) => i.serie ?? '').filter(Boolean)]),
  ].filter((s) => itens.some((i) => i.serie === s));
  const comSeries = series.length > 0;
  const chaveSerie = (s: string | undefined) =>
    comSeries ? `s${Math.max(0, series.indexOf(s ?? ''))}` : 'valor';
  const porRotulo = new Map<string, Record<string, Celula>>();
  for (const i of itens) {
    const linha = porRotulo.get(i.rotulo) ?? { grupo: rotuloData(i.rotulo) };
    const chave = chaveSerie(i.serie);
    const atual = linha[chave];
    linha[chave] =
      typeof atual === 'number' && i.valor !== null ? atual + i.valor : (i.valor ?? atual ?? null);
    porRotulo.set(i.rotulo, linha);
  }
  const somavel = SOMAVEIS.has(unidade);
  const colunasValor: Coluna[] = comSeries
    ? series.map((s, n) => ({ chave: `s${n}`, rotulo: s, unidade }))
    : [{ chave: 'valor', rotulo: 'Valor', unidade }];
  const colunas: Coluna[] = [{ chave: 'grupo', rotulo: rotuloGrupo }, ...colunasValor];
  if (comSeries && somavel) colunas.push({ chave: 'total', rotulo: 'Total', unidade });
  const rotulos = [...porRotulo.keys()];
  const cronologico = rotulos.every((r) => MES.test(r) || DIA.test(r));
  const linhas = rotulos.map((r) => {
    const linha = porRotulo.get(r)!;
    if (comSeries && somavel) linha.total = somar(colunasValor.map((c) => linha[c.chave] ?? 0));
    return { r, linha };
  });
  const peso = (l: Record<string, Celula>) => Number(l.total ?? l.valor ?? somar(Object.values(l)));
  linhas.sort((a, b) => (cronologico ? a.r.localeCompare(b.r) : peso(b.linha) - peso(a.linha)));
  const tabela: Tabela = { colunas, linhas: linhas.map((l) => l.linha) };
  if (somavel && linhas.length > 1) {
    tabela.totais = Object.fromEntries([
      ['grupo', 'Total'],
      ...colunas.slice(1).map((c) => [c.chave, somar(tabela.linhas.map((l) => l[c.chave] ?? 0))]),
    ]);
  }
  return tabela;
}

function deBars(a: ArtefatoDe<'bars'>) {
  const tabela = pivotar(
    a.bars.map((b) => ({ rotulo: b.label, valor: b.value, serie: b.series })),
    a.unit,
    'Grupo',
    a.series,
  );
  const kpis: Kpi[] = [];
  if (SOMAVEIS.has(a.unit)) {
    kpis.push({ rotulo: 'Total', valor: somar(a.bars.map((b) => b.value)), unidade: a.unit });
  }
  kpis.push({ rotulo: 'Grupos', valor: tabela.linhas.length, unidade: 'quantidade' });
  return { tabela, kpis };
}

function deSeries(a: ArtefatoDe<'series'>) {
  const tabela = pivotar(
    a.points.map((p) => ({ rotulo: p.x, valor: p.value, serie: p.series })),
    a.unit,
    'Período',
    a.series,
  );
  const kpis: Kpi[] = SOMAVEIS.has(a.unit)
    ? [{ rotulo: 'Total', valor: somar(a.points.map((p) => p.value)), unidade: a.unit }]
    : [];
  return { tabela, kpis };
}

function deMetric(a: ArtefatoDe<'metric'>) {
  const kpis: Kpi[] = [
    { rotulo: a.title, valor: a.value, unidade: a.unit },
    ...(a.compare ?? []).map((c) => ({ rotulo: c.label, valor: c.value, unidade: c.unit })),
  ];
  const tabela: Tabela = {
    colunas: [
      { chave: 'indicador', rotulo: 'Indicador' },
      { chave: 'valor', rotulo: 'Valor' },
    ],
    linhas: kpis.map((k) => ({ indicador: k.rotulo, valor: formatarValor(k.valor, k.unidade) })),
  };
  return { tabela, kpis };
}

function deList(a: ArtefatoDe<'list'>) {
  const rotulosCampos = [
    ...new Set(a.items.flatMap((i) => (i.fields ?? []).map((f) => f.label))),
  ].slice(0, 20);
  const unidades = new Map<string, UnidadeArtefato | undefined>();
  for (const i of a.items) for (const f of i.fields ?? []) unidades.set(f.label, f.unit);
  const colunas: Coluna[] = [
    { chave: 'item', rotulo: 'Item' },
    { chave: 'detalhe', rotulo: 'Detalhe' },
    { chave: 'situacao', rotulo: 'Situação' },
    ...rotulosCampos.map((r, n) => ({
      chave: `c${n}`,
      rotulo: r,
      ...(unidades.get(r) ? { unidade: unidades.get(r) } : {}),
    })),
  ];
  const linhas = a.items.map((i) => {
    const linha: Record<string, Celula> = {
      item: i.title,
      detalhe: i.subtitle ?? null,
      situacao: i.status ?? null,
    };
    for (const f of i.fields ?? []) {
      const n = rotulosCampos.indexOf(f.label);
      if (n >= 0) linha[`c${n}`] = f.value;
    }
    return linha;
  });
  const porSituacao = new Map<string, number>();
  for (const i of a.items) {
    if (i.status) porSituacao.set(i.status, (porSituacao.get(i.status) ?? 0) + 1);
  }
  const kpis: Kpi[] = [
    { rotulo: 'Itens', valor: a.total ?? a.items.length, unidade: 'quantidade' },
    ...[...porSituacao]
      .sort((x, y) => y[1] - x[1])
      .slice(0, 3)
      .map(([s, n]) => ({ rotulo: s, valor: n, unidade: 'quantidade' as const })),
  ];
  return { tabela: { colunas, linhas, total: a.total }, kpis };
}

function deReport(a: ArtefatoDe<'report'>) {
  const colunas: Coluna[] = a.columns.map((c) => ({
    chave: c.key,
    rotulo: c.label,
    ...(c.unit ? { unidade: c.unit } : {}),
  }));
  const kpis: Kpi[] = [
    { rotulo: 'Linhas', valor: a.total ?? a.rows.length, unidade: 'quantidade' },
  ];
  if (a.totals) {
    for (const c of colunas) {
      const v = a.totals[c.chave];
      if (c.unidade && typeof v === 'number')
        kpis.push({ rotulo: c.rotulo, valor: v, unidade: c.unidade });
    }
  }
  return {
    tabela: { colunas, linhas: a.rows, totais: a.totals, total: a.total },
    kpis: kpis.slice(0, 5),
  };
}

function deComparison(a: ArtefatoDe<'comparison'>) {
  const tabela: Tabela = {
    colunas: [
      { chave: 'item', rotulo: 'Item' },
      { chave: 'valor', rotulo: 'Valor', unidade: a.unit },
      { chave: 'detalhe', rotulo: 'Detalhe' },
    ],
    linhas: a.items.map((i) => ({ item: i.label, valor: i.value, detalhe: i.detail ?? null })),
  };
  const kpis = a.items
    .slice(0, 4)
    .map((i) => ({ rotulo: i.label, valor: i.value, unidade: a.unit }));
  return { tabela, kpis };
}

function deTimeline(a: ArtefatoDe<'timeline'>) {
  const tabela: Tabela = {
    colunas: [
      { chave: 'quando', rotulo: 'Quando' },
      { chave: 'tipo', rotulo: 'Tipo' },
      { chave: 'texto', rotulo: 'Descrição' },
    ],
    linhas: a.events.map((e) => ({ quando: e.at, tipo: e.type, texto: e.text })),
  };
  return {
    tabela,
    kpis: [{ rotulo: 'Eventos', valor: a.events.length, unidade: 'quantidade' as const }],
  };
}

/** Tabela e KPIs do artefato de uma ferramenta de leitura (o `file` não vira tabela). */
export function tabelaDeArtefato(a: Artefato): { tabela: Tabela; kpis: Kpi[] } {
  switch (a.kind) {
    case 'bars':
      return deBars(a);
    case 'series':
      return deSeries(a);
    case 'metric':
      return deMetric(a);
    case 'list':
      return deList(a);
    case 'report':
      return deReport(a);
    case 'comparison':
      return deComparison(a);
    case 'timeline':
      return deTimeline(a);
    default:
      throw new Error(`Artefato ${a.kind} não vira tabela.`);
  }
}

// --- LGPD (R1) -----------------------------------------------------------------------------

const CPF_NO_TEXTO = /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g;
const COLUNA_CPF = /\bcpf\b/i;
const COLUNA_CNH = /\bcnh\b/i;
const COLUNA_TELEFONE = /(telefone|celular|whatsapp)/i;

function mascaraDaColuna(c: Coluna): ((v: string) => string) | null {
  const nome = `${c.chave} ${c.rotulo}`;
  if (COLUNA_CPF.test(nome)) return mascararCpf;
  if (COLUNA_CNH.test(nome)) return mascararCnh;
  if (COLUNA_TELEFONE.test(nome)) return mascararCelular;
  return null;
}

export const semCpf = (texto: string) => texto.replace(CPF_NO_TEXTO, (cpf) => mascararCpf(cpf));

/**
 * Sem `dados_pessoais:ler`, mascara CPF, CNH e telefone em todo o arquivo: colunas com esses
 * nomes e qualquer CPF solto num texto. Com o escopo, devolve como veio (os services já
 * mascaram por padrão).
 */
export function protegerRelatorio(r: Relatorio, podeVerPessoais: boolean): Relatorio {
  if (podeVerPessoais) return r;
  const mascaras = new Map(r.tabela.colunas.map((c) => [c.chave, mascaraDaColuna(c)]));
  const celula = (chave: string, v: Celula): Celula => {
    if (typeof v !== 'string' && typeof v !== 'number') return v;
    const mascara = mascaras.get(chave);
    if (mascara) return mascara(String(v));
    return typeof v === 'string' ? semCpf(v) : v;
  };
  const linha = (l: Record<string, Celula>) =>
    Object.fromEntries(Object.entries(l).map(([k, v]) => [k, celula(k, v)]));
  return {
    ...r,
    titulo: semCpf(r.titulo),
    ...(r.subtitulo ? { subtitulo: semCpf(r.subtitulo) } : {}),
    ...(r.nota ? { nota: semCpf(r.nota) } : {}),
    tabela: {
      ...r.tabela,
      linhas: r.tabela.linhas.map(linha),
      ...(r.tabela.totais ? { totais: linha(r.tabela.totais) } : {}),
    },
  };
}
