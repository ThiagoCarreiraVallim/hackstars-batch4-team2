// Porta dos gastos agregados no formato do contrato C3 (GET /indicadores/gastos), em
// camelCase dentro da API. Metas, Nota da Frota e diretoria só falam com esta porta.
// TODO(C3): quando o serviço de /indicadores/gastos estiver no main, troque o provider de
// `FonteGastos` por um adaptador que chama esse serviço em processo.
import type { Recorte } from './recorte';

export const DIMENSOES_GASTOS = [
  'mes',
  'empresa',
  'cidade',
  'filial',
  'departamento',
  'categoria',
  'combustivel',
  'frota',
] as const;
export type DimensaoGastos = (typeof DIMENSOES_GASTOS)[number];

export const CATEGORIAS_GASTO = ['combustivel', 'manutencao', 'locacao'] as const;
export type CategoriaGasto = (typeof CATEGORIAS_GASTO)[number];

export interface LinhaGastos {
  /** AAAA-MM. */
  mes?: string;
  /** Id da empresa. */
  empresa?: string | null;
  cidade?: string;
  /** Id da filial. */
  filial?: string;
  /** Id do departamento; null = sem departamento. */
  departamento?: string | null;
  categoria?: CategoriaGasto;
  /** Combustível do abastecimento (etanol, gasolina, diesel, gnv...); null fora de combustível. */
  combustivel?: string | null;
  frota?: 'propria' | 'locada';
  valor: number;
  litros: number | null;
}

export type OrigemPlanilha = 'planilha' | 'simulado';

export interface RespostaC3 {
  linhas: LinhaGastos[];
  origem: { combustivel: 'prime'; manutencao: OrigemPlanilha; locacao: OrigemPlanilha };
  /** Extensão: algum dado do recorte é do seed simulado. */
  simulado?: boolean;
}

export abstract class FonteGastos {
  abstract gastos(recorte: Recorte, agrupar: readonly DimensaoGastos[]): Promise<RespostaC3>;
}

/** Agrupa linhas já detalhadas pelas dimensões pedidas, somando valor e litros. */
export function agruparLinhas(
  linhas: readonly LinhaGastos[],
  agrupar: readonly DimensaoGastos[],
): LinhaGastos[] {
  const grupos = new Map<string, LinhaGastos>();
  for (const l of linhas) {
    const dims = Object.fromEntries(agrupar.map((d) => [d, l[d] ?? null])) as Partial<LinhaGastos>;
    const chave = JSON.stringify(agrupar.map((d) => l[d] ?? null));
    const atual = grupos.get(chave);
    if (atual) {
      atual.valor += l.valor;
      if (l.litros !== null) atual.litros = (atual.litros ?? 0) + l.litros;
    } else {
      grupos.set(chave, { ...dims, valor: l.valor, litros: l.litros });
    }
  }
  const r2 = (n: number) => Math.round(n * 100) / 100;
  return [...grupos.values()].map((g) => ({
    ...g,
    valor: r2(g.valor),
    litros: g.litros === null ? null : r2(g.litros),
  }));
}
