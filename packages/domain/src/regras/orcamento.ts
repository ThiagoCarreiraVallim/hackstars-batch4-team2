// Orçamento da frota (planilha Custo Operacional): previsto × realizado por área/categoria,
// desvio e % da meta. Realizado nulo = mês ainda não apurado; entra como "sem realizado" e
// fica fora do desvio para não parecer economia.

export interface LinhaOrcamento {
  previsto: number;
  realizado: number | null;
}

export interface TotalOrcamento {
  previsto: number;
  /** Soma do realizado apurado (meses sem realizado não entram). */
  realizado: number;
  /** Previsto só dos meses que já têm realizado: base do desvio. */
  previstoApurado: number;
  /** realizado − previstoApurado (positivo = gastou mais que o previsto). */
  desvio: number;
  /** realizado / previsto do ano (quanto da meta já foi consumido), 0 a 1+. */
  percentualMeta: number | null;
  /** realizado / previstoApurado: > 1 = acima do previsto no período apurado. */
  percentualApurado: number | null;
  dentroDaMeta: boolean;
  linhas: number;
}

const arred = (n: number) => Math.round(n * 100) / 100;
const razao = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 10_000) / 10_000 : null);

export function totalizarOrcamento(linhas: readonly LinhaOrcamento[]): TotalOrcamento {
  let previsto = 0;
  let realizado = 0;
  let previstoApurado = 0;
  for (const l of linhas) {
    previsto += l.previsto;
    if (l.realizado !== null) {
      realizado += l.realizado;
      previstoApurado += l.previsto;
    }
  }
  const desvio = arred(realizado - previstoApurado);
  return {
    previsto: arred(previsto),
    realizado: arred(realizado),
    previstoApurado: arred(previstoApurado),
    desvio,
    percentualMeta: razao(realizado, previsto),
    percentualApurado: razao(realizado, previstoApurado),
    dentroDaMeta: desvio <= 0,
    linhas: linhas.length,
  };
}

/** Agrupa e totaliza por uma chave (ex.: área, categoria, área + categoria). */
export function agruparOrcamento<T extends LinhaOrcamento>(
  linhas: readonly T[],
  chave: (linha: T) => string,
): Map<string, TotalOrcamento> {
  const grupos = new Map<string, T[]>();
  for (const l of linhas) {
    const k = chave(l);
    const grupo = grupos.get(k);
    if (grupo) grupo.push(l);
    else grupos.set(k, [l]);
  }
  return new Map([...grupos].map(([k, g]) => [k, totalizarOrcamento(g)]));
}
