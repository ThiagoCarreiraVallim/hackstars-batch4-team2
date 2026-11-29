// Período do painel (searchParams `de` e `ate`, AAAA-MM) no fuso de Cuiabá (UTC-4, sem horário
// de verão). Atalhos do protótipo v14: "12 meses completos", "Ano <corrente>" e "Tudo".

/** Máximo de meses que a API aceita num pedido. */
export const MAX_MESES = 24;

const MESES_CURTOS = [
  'jan',
  'fev',
  'mar',
  'abr',
  'mai',
  'jun',
  'jul',
  'ago',
  'set',
  'out',
  'nov',
  'dez',
] as const;

const RE_MES = /^\d{4}-(0[1-9]|1[0-2])$/;

/** Mês corrente em Cuiabá (AAAA-MM). */
export function mesAtual(agora: Date): string {
  const local = new Date(agora.getTime() - 4 * 60 * 60 * 1000);
  return `${local.getUTCFullYear()}-${String(local.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** Soma `n` meses (pode ser negativo) a um AAAA-MM. */
export function somarMeses(mes: string, n: number): string {
  const [a, m] = mes.split('-').map(Number) as [number, number];
  const total = a * 12 + (m - 1) + n;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
}

/** Meses de `de` até `ate`, inclusive. */
export function mesesEntre(de: string, ate: string): string[] {
  const meses: string[] = [];
  for (let m = de; m <= ate && meses.length < 120; m = somarMeses(m, 1)) meses.push(m);
  return meses;
}

/** "2026-01" → "jan/26". */
export function rotuloMes(mes: string): string {
  const [a, m] = mes.split('-').map(Number) as [number, number];
  return `${MESES_CURTOS[m - 1]}/${String(a).slice(2)}`;
}

/** "2026-01" → "jan/2026". */
export function rotuloMesLongo(mes: string): string {
  const [a, m] = mes.split('-').map(Number) as [number, number];
  return `${MESES_CURTOS[m - 1]}/${a}`;
}

export type AtalhoPeriodo = '12m' | 'ano' | 'tudo';

export interface Atalho {
  id: AtalhoPeriodo;
  rotulo: string;
  de: string;
  ate: string;
}

export function atalhosPeriodo(agora: Date): Atalho[] {
  const atual = mesAtual(agora);
  const ano = atual.slice(0, 4);
  return [
    {
      id: '12m',
      rotulo: '12 meses completos',
      de: somarMeses(atual, -12),
      ate: somarMeses(atual, -1),
    },
    { id: 'ano', rotulo: `Ano ${ano}`, de: `${ano}-01`, ate: atual },
    { id: 'tudo', rotulo: 'Tudo', de: somarMeses(atual, -(MAX_MESES - 1)), ate: atual },
  ];
}

export interface Periodo {
  de: string;
  ate: string;
  meses: string[];
  /** Atalho que bate com de/ate, se houver. */
  atalho: AtalhoPeriodo | null;
  /** Rótulo para "Mostrando: …" (com "(mês atual em andamento)" se for o caso). */
  rotulo: string;
  /** Mês corrente (AAAA-MM). */
  mesAtual: string;
  /** O período inclui o mês corrente (parcial). */
  incluiMesAtual: boolean;
}

type Busca = Record<string, string | string[] | undefined>;
const um = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

function montar(de: string, ate: string, agora: Date): Periodo {
  const atual = mesAtual(agora);
  const atalho = atalhosPeriodo(agora).find((a) => a.de === de && a.ate === ate) ?? null;
  const base = atalho
    ? atalho.rotulo
    : de === ate
      ? rotuloMesLongo(de)
      : `${rotuloMesLongo(de)} a ${rotuloMesLongo(ate)}`;
  const incluiMesAtual = de <= atual && atual <= ate;
  return {
    de,
    ate,
    meses: mesesEntre(de, ate),
    atalho: atalho?.id ?? null,
    rotulo: incluiMesAtual ? `${base} (mês atual em andamento)` : base,
    mesAtual: atual,
    incluiMesAtual,
  };
}

/** Período dos searchParams; inválido ou ausente = "12 meses completos". */
export function periodoDe(busca: Busca, agora: Date): Periodo {
  const de = um(busca.de);
  const ate = um(busca.ate);
  if (
    de &&
    ate &&
    RE_MES.test(de) &&
    RE_MES.test(ate) &&
    de <= ate &&
    mesesEntre(de, ate).length <= MAX_MESES
  ) {
    return montar(de, ate, agora);
  }
  const padrao = atalhosPeriodo(agora)[0]!;
  return montar(padrao.de, padrao.ate, agora);
}

/** Período de mesmo tamanho logo antes (como `prevR` do protótipo). */
export function periodoAnterior(p: Pick<Periodo, 'de' | 'ate'>): { de: string; ate: string } {
  const n = mesesEntre(p.de, p.ate).length;
  return { de: somarMeses(p.de, -n), ate: somarMeses(p.de, -1) };
}

/** Meses para os selects de/até: os últimos `MAX_MESES` até o corrente, do mais novo. */
export function mesesSelecionaveis(agora: Date): string[] {
  const atual = mesAtual(agora);
  return mesesEntre(somarMeses(atual, -(MAX_MESES - 1)), atual).reverse();
}
