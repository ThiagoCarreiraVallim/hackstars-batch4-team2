// Relatórios gerenciais (gastos, filiais, metas e resultados, bloqueios). Dados FICTÍCIOS e
// determinísticos: o mesmo período e a mesma filial sempre geram os mesmos números. Quando o
// backend existir, troque o corpo de `obterRelatorio` por uma chamada à API e mantenha o tipo.
import type { Tom } from '@frota/ui';
import { listarFiliais } from './veiculos';

export const PERIODOS = [
  { id: 'semana', rotulo: 'Semana', dias: 7, descricao: 'últimos 7 dias' },
  { id: 'quinzena', rotulo: 'Quinzena', dias: 15, descricao: 'últimos 15 dias' },
  { id: 'mes', rotulo: 'Mês', dias: 30, descricao: 'novembro/2026' },
  { id: 'trimestre', rotulo: 'Trimestre', dias: 90, descricao: 'set a nov/2026' },
  { id: 'semestre', rotulo: 'Semestre', dias: 180, descricao: 'jun a nov/2026' },
  { id: 'ano', rotulo: 'Ano', dias: 365, descricao: 'jan a nov/2026' },
] as const;
export type PeriodoRelatorio = (typeof PERIODOS)[number]['id'];

export const ABAS_RELATORIO = [
  { id: 'gastos', rotulo: 'Gastos' },
  { id: 'filiais', rotulo: 'Filiais' },
  { id: 'metas', rotulo: 'Metas e resultados' },
  { id: 'bloqueios', rotulo: 'Bloqueios' },
] as const;
export type AbaRelatorio = (typeof ABAS_RELATORIO)[number]['id'];

export const lerPeriodo = (v: string | undefined): PeriodoRelatorio =>
  PERIODOS.find((p) => p.id === v)?.id ?? 'mes';
export const lerAba = (v: string | undefined): AbaRelatorio =>
  ABAS_RELATORIO.find((a) => a.id === v)?.id ?? 'gastos';

/** Instante fixo da demo, para o relatório não mudar a cada acesso. */
const AGORA = new Date('2026-11-28T14:05:00-04:00');
const DIA_MS = 86_400_000;

/** Meta de checklist em dia (PLANNING: > 90 %). */
export const META_CHECKLIST = 0.9;

export interface LinhaFilial {
  filial: string;
  veiculos: number;
  combustivel: number;
  manutencao: number;
  locacao: number;
  gasto: number;
  meta: number;
  /** gasto ÷ meta (1 = exatamente na meta). */
  pctMeta: number;
  km: number;
  custoKm: number;
  metaCustoKm: number;
  checklistEmDia: number;
  bloqueios: number;
  tom: Tom;
}

export interface Bloqueio {
  id: string;
  placa: string;
  filial: string;
  motivo: string;
  bloqueadoEm: Date;
  /** Null enquanto o veículo segue bloqueado no Prime. */
  liberadoEm: Date | null;
  horas: number;
}

export interface Relatorio {
  periodo: PeriodoRelatorio;
  rotuloPeriodo: string;
  /** Filial filtrada, ou null para todas. */
  filial: string | null;
  filiaisDisponiveis: string[];
  linhas: LinhaFilial[];
  total: {
    combustivel: number;
    manutencao: number;
    locacao: number;
    gasto: number;
    meta: number;
    pctMeta: number;
    km: number;
    custoKm: number;
    metaCustoKm: number;
    checklistEmDia: number;
    veiculos: number;
  };
  /** Gasto por faixa de tempo do período (6 pontos), do mais antigo ao mais recente. */
  serie: { rotulo: string; combustivel: number; manutencao: number; locacao: number }[];
  bloqueios: Bloqueio[];
  motivosBloqueio: { motivo: string; total: number }[];
  simulado: true;
}

/** Número pseudoaleatório estável (0..1) a partir de um texto. */
export function ruido(semente: string): number {
  let h = 2166136261;
  for (let i = 0; i < semente.length; i++) {
    h ^= semente.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 15;
  h = Math.imul(h, 2246822507);
  h ^= h >>> 13;
  return ((h >>> 0) % 100_000) / 100_000;
}

/** Tom da situação frente à meta: até 100 % ok, até 110 % atenção, acima crítico. */
export function tomMeta(pct: number): Tom {
  if (pct <= 1) return 'sucesso';
  return pct <= 1.1 ? 'atencao' : 'critico';
}

export function tomChecklist(fracao: number): Tom {
  if (fracao >= META_CHECKLIST) return 'sucesso';
  return fracao >= 0.8 ? 'atencao' : 'critico';
}

const MOTIVOS = [
  'Checklist semanal vencido',
  'Checklist semanal vencido',
  'Checklist semanal vencido',
  'Revisão preventiva vencida',
  'CRLV/licenciamento vencido',
  'Multa sem condutor indicado',
] as const;
const LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

function placaFicticia(semente: string): string {
  const l = (i: number) => LETRAS[Math.floor(ruido(`${semente}L${i}`) * LETRAS.length)]!;
  const n = (i: number) => Math.floor(ruido(`${semente}N${i}`) * 10);
  return `${l(0)}${l(1)}${l(2)}${n(0)}${LETRAS[Math.floor(ruido(`${semente}M`) * 10)]}${n(1)}${n(2)}`;
}

function linhaFilial(filial: string, veiculos: number, periodo: PeriodoRelatorio): LinhaFilial {
  const dias = PERIODOS.find((p) => p.id === periodo)!.dias;
  const r = (k: string) => ruido(`${periodo}|${filial}|${k}`);
  const veic = Math.max(veiculos, 1);
  const combustivel = Math.round(veic * dias * (38 + r('c') * 30));
  const manutencao = Math.round(veic * dias * (9 + r('m') * 22));
  const locacao = Math.round(veic * dias * (22 + r('l') * 8));
  const gasto = combustivel + manutencao + locacao;
  const meta = Math.round(gasto / (0.86 + r('meta') * 0.3));
  const km = Math.round(veic * dias * (55 + r('km') * 45));
  const custoKm = gasto / km;
  const checklistEmDia = Math.min(1, 0.72 + r('chk') * 0.27);
  const bloqueios = Math.round(veic * (dias / 30) * (1 - checklistEmDia) * 0.8 * (0.5 + r('b')));
  return {
    filial,
    veiculos: veic,
    combustivel,
    manutencao,
    locacao,
    gasto,
    meta,
    pctMeta: gasto / meta,
    km,
    custoKm,
    metaCustoKm: 1.55,
    checklistEmDia,
    bloqueios,
    tom: tomMeta(gasto / meta),
  };
}

function gerarBloqueios(linhas: LinhaFilial[], periodo: PeriodoRelatorio): Bloqueio[] {
  const dias = PERIODOS.find((p) => p.id === periodo)!.dias;
  const lista: Bloqueio[] = [];
  for (const l of linhas) {
    for (let i = 0; i < l.bloqueios; i++) {
      const s = `${periodo}|${l.filial}|bloq${i}`;
      const inicio = new Date(AGORA.getTime() - ruido(`${s}|t`) * dias * DIA_MS);
      const duracaoH = 2 + ruido(`${s}|d`) * 46;
      const fim = new Date(inicio.getTime() + duracaoH * 3_600_000);
      const aberto = fim > AGORA;
      lista.push({
        id: s,
        placa: placaFicticia(s),
        filial: l.filial,
        motivo: MOTIVOS[Math.floor(ruido(`${s}|m`) * MOTIVOS.length)]!,
        bloqueadoEm: inicio,
        liberadoEm: aberto ? null : fim,
        horas: Math.round(((aberto ? AGORA : fim).getTime() - inicio.getTime()) / 360_000) / 10,
      });
    }
  }
  return lista.sort((a, b) => b.bloqueadoEm.getTime() - a.bloqueadoEm.getTime());
}

function somar(linhas: LinhaFilial[]): Relatorio['total'] {
  const s = (f: (l: LinhaFilial) => number) => linhas.reduce((t, l) => t + f(l), 0);
  const gasto = s((l) => l.gasto);
  const meta = s((l) => l.meta);
  const km = s((l) => l.km);
  const veiculos = s((l) => l.veiculos);
  return {
    combustivel: s((l) => l.combustivel),
    manutencao: s((l) => l.manutencao),
    locacao: s((l) => l.locacao),
    gasto,
    meta,
    pctMeta: meta ? gasto / meta : 0,
    km,
    custoKm: km ? gasto / km : 0,
    metaCustoKm: 1.55,
    checklistEmDia: veiculos ? s((l) => l.checklistEmDia * l.veiculos) / veiculos : 0,
    veiculos,
  };
}

function gerarSerie(total: Relatorio['total'], periodo: PeriodoRelatorio): Relatorio['serie'] {
  const dias = PERIODOS.find((p) => p.id === periodo)!.dias;
  const passo = dias / 6;
  const pesos = Array.from({ length: 6 }, (_, i) => 0.8 + ruido(`${periodo}|serie|${i}`) * 0.4);
  const soma = pesos.reduce((a, b) => a + b, 0);
  return pesos.map((p, i) => {
    const d = new Date(AGORA.getTime() - (5 - i) * passo * DIA_MS);
    const rotulo =
      dias <= 31
        ? `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`
        : d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '');
    const f = p / soma;
    return {
      rotulo,
      combustivel: Math.round(total.combustivel * f),
      manutencao: Math.round(total.manutencao * f),
      locacao: Math.round(total.locacao * f),
    };
  });
}

export async function obterRelatorio(
  periodo: PeriodoRelatorio = 'mes',
  filial: string | null = null,
): Promise<Relatorio> {
  const todas = await listarFiliais();
  const disponiveis = todas.map((f) => f.cidade).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const alvo = filial && disponiveis.includes(filial) ? filial : null;
  const linhas = todas
    .filter((f) => !alvo || f.cidade === alvo)
    .map((f) => linhaFilial(f.cidade, f.veiculos, periodo))
    .sort((a, b) => b.gasto - a.gasto);
  const total = somar(linhas);
  const bloqueios = gerarBloqueios(linhas, periodo);
  const porMotivo = new Map<string, number>();
  for (const b of bloqueios) porMotivo.set(b.motivo, (porMotivo.get(b.motivo) ?? 0) + 1);
  return {
    periodo,
    rotuloPeriodo: PERIODOS.find((p) => p.id === periodo)!.descricao,
    filial: alvo,
    filiaisDisponiveis: disponiveis,
    linhas,
    total,
    serie: gerarSerie(total, periodo),
    bloqueios,
    motivosBloqueio: [...porMotivo]
      .map(([motivo, n]) => ({ motivo, total: n }))
      .sort((a, b) => b.total - a.total),
    simulado: true,
  };
}
