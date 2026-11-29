// TODO(C3): fallback enquanto o serviço de /indicadores/gastos não está no main. Combustível
// (litros e R$) vem de `abastecimentos` (Prime); manutenção e locação, do `realizado` de
// `orcamentos` (planilha do cliente). A planilha não tem departamento: o valor da filial é
// rateado pelos veículos de cada departamento dela.
import { abastecimentos, filiais, orcamentos, veiculos, type Db } from '@frota/db';
import { Inject, Injectable } from '@nestjs/common';
import { and, count, eq, gte, inArray, isNotNull, lt, ne, sql, sum } from 'drizzle-orm';
import { DB } from '../core/tokens';
import { chaveMes, type Recorte } from './recorte';
import {
  FonteGastos,
  agruparLinhas,
  type CategoriaGasto,
  type DimensaoGastos,
  type LinhaGastos,
  type OrigemPlanilha,
  type RespostaC3,
} from './gastos.port';

/** Categoria do orçamento → categoria do C3 (combustível vem do Prime, não da planilha). */
export const CATEGORIA_PLANILHA: Record<string, CategoriaGasto | undefined> = {
  oleo_lubrificantes: 'manutencao',
  locacao_manutencao_multa: 'manutencao',
  locacao_automovel: 'locacao',
  locacao_caminhao: 'locacao',
};

export interface LinhaCombustivelBruta {
  mes: string;
  empresa: string | null;
  cidade: string;
  filial: string;
  departamento: string | null;
  combustivel: string;
  vinculo: string | null;
  valor: number;
  litros: number;
  simulado: boolean;
}

export interface LinhaPlanilhaBruta {
  mes: string;
  empresa: string | null;
  cidade: string;
  filial: string;
  categoria: string;
  origem: string;
  valor: number;
  simulado: boolean;
}

export interface VeiculosPorDepartamento {
  filial: string;
  departamento: string | null;
  veiculos: number;
}

/** Linhas detalhadas (todas as dimensões) a partir das leituras do banco. */
export function montarLinhasDiretas(
  combustivel: readonly LinhaCombustivelBruta[],
  planilha: readonly LinhaPlanilhaBruta[],
  frota: readonly VeiculosPorDepartamento[],
  departamentoIds?: readonly string[],
): { linhas: LinhaGastos[]; origem: RespostaC3['origem']; simulado: boolean } {
  const linhas: LinhaGastos[] = combustivel.map((c) => ({
    mes: c.mes,
    empresa: c.empresa,
    cidade: c.cidade,
    filial: c.filial,
    departamento: c.departamento,
    categoria: 'combustivel',
    combustivel: c.combustivel,
    frota: c.vinculo === 'locado' ? 'locada' : 'propria',
    valor: c.valor,
    litros: c.litros,
  }));
  const reais = { manutencao: false, locacao: false };
  for (const p of planilha) {
    const categoria = CATEGORIA_PLANILHA[p.categoria];
    if (!categoria || categoria === 'combustivel') continue;
    if (!p.simulado) reais[categoria] = true;
    const daFilial = frota.filter((f) => f.filial === p.filial && f.veiculos > 0);
    const total = daFilial.reduce((s, f) => s + f.veiculos, 0);
    const partes = total > 0 ? daFilial : [{ departamento: null, veiculos: 1 }];
    const base = total > 0 ? total : 1;
    for (const parte of partes) {
      linhas.push({
        mes: p.mes,
        empresa: p.empresa,
        cidade: p.cidade,
        filial: p.filial,
        departamento: parte.departamento,
        categoria,
        combustivel: null,
        frota: p.origem === 'locadora' ? 'locada' : 'propria',
        valor: (p.valor * parte.veiculos) / base,
        litros: null,
      });
    }
  }
  const filtradas = departamentoIds
    ? linhas.filter((l) => l.departamento && departamentoIds.includes(l.departamento))
    : linhas;
  const origem: RespostaC3['origem'] = {
    combustivel: 'prime',
    manutencao: (reais.manutencao ? 'planilha' : 'simulado') as OrigemPlanilha,
    locacao: (reais.locacao ? 'planilha' : 'simulado') as OrigemPlanilha,
  };
  const simulado =
    combustivel.some((c) => c.simulado) ||
    origem.manutencao === 'simulado' ||
    origem.locacao === 'simulado';
  return { linhas: filtradas, origem, simulado };
}

const mesCuiaba = sql<string>`to_char(${abastecimentos.ocorridoEm} at time zone 'America/Cuiaba', 'YYYY-MM')`;

@Injectable()
export class GastosDiretoDoBanco extends FonteGastos {
  constructor(@Inject(DB) private readonly db: Db) {
    super();
  }

  async gastos(recorte: Recorte, agrupar: readonly DimensaoGastos[]): Promise<RespostaC3> {
    if (recorte.vazio) {
      return {
        linhas: [],
        origem: { combustivel: 'prime', manutencao: 'simulado', locacao: 'simulado' },
        simulado: false,
      };
    }
    const daFilial = and(
      recorte.empresaIds ? inArray(filiais.empresaId, recorte.empresaIds) : undefined,
      recorte.filialIds ? inArray(filiais.id, recorte.filialIds) : undefined,
      recorte.cidade ? eq(filiais.cidade, recorte.cidade) : undefined,
    );
    const primeiroMes = recorte.meses[0]!;
    const ultimoMes = recorte.meses.at(-1)!;
    const fimMeses = new Date(Date.UTC(ultimoMes.getUTCFullYear(), ultimoMes.getUTCMonth() + 1, 1));
    const [combustivel, planilha, frota] = await Promise.all([
      this.db
        .select({
          mes: mesCuiaba,
          empresa: filiais.empresaId,
          cidade: filiais.cidade,
          filial: veiculos.filialId,
          departamento: veiculos.departamentoId,
          combustivel: abastecimentos.combustivel,
          vinculo: veiculos.vinculoPrime,
          valor: sum(abastecimentos.valor).mapWith(Number),
          litros: sum(abastecimentos.litros).mapWith(Number),
          simulado: sql<boolean>`bool_or(${abastecimentos.simulado})`,
        })
        .from(abastecimentos)
        .innerJoin(veiculos, eq(veiculos.id, abastecimentos.veiculoId))
        .innerJoin(filiais, eq(filiais.id, veiculos.filialId))
        .where(
          and(
            daFilial,
            eq(abastecimentos.status, 'aprovado'),
            gte(abastecimentos.ocorridoEm, recorte.inicio),
            lt(abastecimentos.ocorridoEm, recorte.fim),
          ),
        )
        .groupBy(
          mesCuiaba,
          filiais.empresaId,
          filiais.cidade,
          veiculos.filialId,
          veiculos.departamentoId,
          abastecimentos.combustivel,
          veiculos.vinculoPrime,
        ),
      this.db
        .select({
          competencia: orcamentos.competencia,
          empresa: filiais.empresaId,
          cidade: filiais.cidade,
          filial: orcamentos.filialId,
          categoria: orcamentos.categoria,
          origem: orcamentos.origem,
          valor: sum(orcamentos.realizado).mapWith(Number),
          simulado: sql<boolean>`bool_and(${orcamentos.simulado})`,
        })
        .from(orcamentos)
        .innerJoin(filiais, eq(filiais.id, orcamentos.filialId))
        .where(
          and(
            daFilial,
            isNotNull(orcamentos.realizado),
            inArray(orcamentos.categoria, [
              'oleo_lubrificantes',
              'locacao_manutencao_multa',
              'locacao_automovel',
              'locacao_caminhao',
            ]),
            gte(orcamentos.competencia, primeiroMes),
            lt(orcamentos.competencia, fimMeses),
          ),
        )
        .groupBy(
          orcamentos.competencia,
          filiais.empresaId,
          filiais.cidade,
          orcamentos.filialId,
          orcamentos.categoria,
          orcamentos.origem,
        ),
      this.db
        .select({
          filial: veiculos.filialId,
          departamento: veiculos.departamentoId,
          veiculos: count(),
        })
        .from(veiculos)
        .innerJoin(filiais, eq(filiais.id, veiculos.filialId))
        .where(and(daFilial, ne(veiculos.situacao, 'inativo')))
        .groupBy(veiculos.filialId, veiculos.departamentoId),
    ]);
    const { linhas, origem, simulado } = montarLinhasDiretas(
      combustivel.map((c) => ({ ...c, simulado: !!c.simulado })),
      planilha.map((p) => ({
        ...p,
        mes: chaveMes(p.competencia),
        simulado: !!p.simulado,
      })),
      frota,
      recorte.departamentoIds,
    );
    return { linhas: agruparLinhas(linhas, agrupar), origem, simulado };
  }
}
