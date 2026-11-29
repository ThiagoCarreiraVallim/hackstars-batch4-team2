// Agregações das linhas de GET /metas/resultado para as telas (em % da meta; 100 % = meta).
import { faixaChecklistMeta, faixaMeta, type FaixaMeta } from '@frota/domain';
import type { LinhaResultado } from './api';
import { rotuloMes } from './filtros';

const pct = (realizado: number, meta: number) =>
  meta > 0 ? Math.round((realizado / meta) * 100) : null;

interface Soma {
  metaL: number;
  realizadoL: number;
  gastoComb: number;
  metaManut: number;
  manut: number;
  km: number;
  gastoKm: number;
  /** Σ meta de custo/km × km (para a média ponderada da meta). */
  metaKmPonderada: number;
  emDia: number;
  total: number;
  metaChecklist: number;
  porTipo: Record<string, number>;
}

function somar(linhas: readonly LinhaResultado[]): Soma {
  const s: Soma = {
    metaL: 0,
    realizadoL: 0,
    gastoComb: 0,
    metaManut: 0,
    manut: 0,
    km: 0,
    gastoKm: 0,
    metaKmPonderada: 0,
    emDia: 0,
    total: 0,
    metaChecklist: 90,
    porTipo: {},
  };
  for (const l of linhas) {
    if (l.combustivel.metaL !== null) {
      s.metaL += l.combustivel.metaL;
      s.realizadoL += l.combustivel.realizadoL;
      s.gastoComb += l.combustivel.gasto;
      for (const [tipo, litros] of Object.entries(l.combustivel.porTipo)) {
        s.porTipo[tipo] = (s.porTipo[tipo] ?? 0) + litros;
      }
    }
    if (l.manutencao.meta !== null) {
      s.metaManut += l.manutencao.meta;
      s.manut += l.manutencao.realizado;
    }
    if (l.custoKm.meta !== null && l.custoKm.km > 0) {
      s.km += l.custoKm.km;
      s.gastoKm += l.custoKm.gasto;
      s.metaKmPonderada += l.custoKm.meta * l.custoKm.km;
    }
    s.emDia += l.checklists.emDia;
    s.total += l.checklists.total;
    s.metaChecklist = l.checklists.metaPct;
  }
  return s;
}

export interface Percentuais {
  combustivel: number | null;
  manutencao: number | null;
  custoKm: number | null;
  checklists: number | null;
  metaChecklist: number;
  porTipo: Record<string, number | null>;
}

function percentuais(s: Soma): Percentuais {
  const custoKm = s.km > 0 ? s.gastoKm / s.km : null;
  const metaKm = s.km > 0 ? s.metaKmPonderada / s.km : 0;
  return {
    combustivel: pct(s.realizadoL, s.metaL),
    manutencao: pct(s.manut, s.metaManut),
    custoKm: custoKm === null ? null : pct(custoKm, metaKm),
    checklists: s.total > 0 ? Math.round((s.emDia / s.total) * 100) : null,
    metaChecklist: s.metaChecklist,
    porTipo: Object.fromEntries(Object.entries(s.porTipo).map(([t, l]) => [t, pct(l, s.metaL)])),
  };
}

export const ROTULOS_COMBUSTIVEL: Record<string, string> = {
  etanol: 'Etanol',
  gasolina: 'Gasolina',
  diesel: 'Diesel',
  diesel_s10: 'Diesel S10',
  gnv: 'GNV',
  flex: 'Flex',
};

/** Tipos de combustível que tiveram gasto no período, na ordem etanol, gasolina, diesel, GNV. */
export function tiposComGasto(linhas: readonly LinhaResultado[]): string[] {
  const ordem = Object.keys(ROTULOS_COMBUSTIVEL);
  const tipos = new Set(
    linhas.flatMap((l) =>
      Object.entries(l.combustivel.porTipo)
        .filter(([, v]) => v > 0)
        .map(([t]) => t),
    ),
  );
  return [...tipos].sort((a, b) => {
    const ia = ordem.indexOf(a);
    const ib = ordem.indexOf(b);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b);
  });
}

export type LinhaSerie = Record<string, string | number | null>;

/** Uma linha por mês, valores em fração (1 = 100 % da meta) para o formato `percentual`. */
export function serieMensal(
  linhas: readonly LinhaResultado[],
  meses: readonly string[],
): LinhaSerie[] {
  const fr = (v: number | null) => (v === null ? null : v / 100);
  return meses.map((mes) => {
    const p = percentuais(somar(linhas.filter((l) => l.mes === mes)));
    return {
      mes: rotuloMes(mes),
      chave: mes,
      combustivel: fr(p.combustivel),
      manutencao: fr(p.manutencao),
      custoKm: fr(p.custoKm),
      checklists: fr(p.checklists),
      ...Object.fromEntries(Object.entries(p.porTipo).map(([t, v]) => [t, fr(v)])),
    };
  });
}

export interface ResultadoFilialTela {
  filialId: string;
  filial: string;
  empresa: string | null;
  cidade: string;
  pct: Percentuais;
}

/** Uma linha por filial no período, da melhor para a pior (menor soma dos 3 %). */
export function resultadoPorFilial(linhas: readonly LinhaResultado[]): ResultadoFilialTela[] {
  const grupos = new Map<string, LinhaResultado[]>();
  for (const l of linhas) grupos.set(l.filialId, [...(grupos.get(l.filialId) ?? []), l]);
  const soma = (p: Percentuais) =>
    (p.combustivel ?? 100) + (p.manutencao ?? 100) + (p.custoKm ?? 100);
  return [...grupos.values()]
    .map((ls) => ({
      filialId: ls[0]!.filialId,
      filial: ls[0]!.filial,
      empresa: ls[0]!.empresa,
      cidade: ls[0]!.cidade,
      pct: percentuais(somar(ls)),
    }))
    .sort((a, b) => soma(a.pct) - soma(b.pct) || a.filial.localeCompare(b.filial));
}

export interface MetaRowDados {
  rotulo: string;
  /** Ex.: "850 L de meta 900 L". */
  detalhe: string;
  pct: number | null;
}

export interface CardDepartamento {
  chave: string;
  departamento: string;
  linhas: MetaRowDados[];
}

const n0 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
const moeda = (v: number) =>
  v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/\u00a0/g, ' ');

/** Cards por departamento (uma filial no escopo), com as 3 linhas de meta. */
export function cardsPorDepartamento(linhas: readonly LinhaResultado[]): CardDepartamento[] {
  const grupos = new Map<string, LinhaResultado[]>();
  for (const l of linhas) {
    const k = l.departamentoId ?? 'sem';
    grupos.set(k, [...(grupos.get(k) ?? []), l]);
  }
  return [...grupos]
    .map(([chave, ls]) => {
      const s = somar(ls);
      const p = percentuais(s);
      const custo = s.km > 0 ? s.gastoKm / s.km : null;
      const metaKm = s.km > 0 ? s.metaKmPonderada / s.km : null;
      return {
        chave,
        departamento: ls[0]!.departamento,
        linhas: [
          {
            rotulo: 'Gasto com combustível',
            detalhe: `${n0.format(s.realizadoL)} L de meta ${n0.format(s.metaL)} L`,
            pct: p.combustivel,
          },
          {
            rotulo: 'Gasto com manutenção',
            detalhe: `${moeda(s.manut)} de meta ${moeda(s.metaManut)}`,
            pct: p.manutencao,
          },
          {
            rotulo: 'Custo por km rodado',
            detalhe:
              custo === null || metaKm === null
                ? 'sem km rodado no período'
                : `${moeda(custo)} de meta ${moeda(metaKm)}`,
            pct: p.custoKm,
          },
        ],
      };
    })
    .sort((a, b) => a.departamento.localeCompare(b.departamento));
}

export type VarianteBadge = FaixaMeta | 'neutro';

/** Cor do badge de gasto: ≤ 100 ok, ≤ 105 atenção, > 105 crítico. */
export const varianteGasto = (pctMeta: number | null): VarianteBadge =>
  pctMeta === null ? 'neutro' : faixaMeta(pctMeta);

/** Cor do badge de checklist: ≥ meta ok, ≥ 70 atenção. */
export const varianteChecklist = (pctEmDia: number | null, meta = 90): VarianteBadge =>
  pctEmDia === null ? 'neutro' : faixaChecklistMeta(pctEmDia, meta);
