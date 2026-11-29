// C3: resolve período (fuso de Cuiabá), escopo da sessão (C4) e origem; junta combustível
// (Prime) com manutenção e locação (orçamento realizado) e arredonda.
import { ROTULOS_BLOQUEIO_PRIME, classificarBloqueioPrime } from '@frota/domain';
import { Inject, Injectable } from '@nestjs/common';
import type { Escopo } from '../auth/escopo';
import type { Autenticado } from '../auth/usuario-atual';
import { FUSO_CUIABA } from '../comum/datas';
import { IndicadoresRepositorio } from './indicadores.repositorio';
import {
  itensDaLista,
  mesesEntre,
  type DimensaoBloqueio,
  type DimensaoGasto,
  type FiltrosBloqueios,
  type FiltrosGastos,
  type FiltrosPeriodo,
  type FiltrosSql,
  type LinhaBruta,
  type OrigemCusto,
} from './indicadores.schema';

/** Campos que vão ao lado de cada dimensão (ids e rótulos aditivos ao contrato). */
const CAMPOS_DIMENSAO: Record<string, string[]> = {
  mes: ['mes'],
  empresa: ['empresa', 'empresaId'],
  cidade: ['cidade'],
  filial: ['filial', 'filialId'],
  departamento: ['departamento', 'departamentoId'],
  categoria: ['categoria'],
  combustivel: ['combustivel'],
  frota: ['frota'],
  regra: ['regra', 'regraRotulo'],
  veiculo: ['veiculo', 'veiculoId'],
  condutor: ['condutor', 'condutorId'],
};

const arred = (v: number, casas: number) => {
  const f = 10 ** casas;
  return Math.round(v * f) / f;
};

function mesSeguinte(mes: string): string {
  const [a, m] = mes.split('-').map(Number) as [number, number];
  return m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, '0')}`;
}

/** Interseção de duas restrições (undefined = sem restrição). */
function intersecao(a: string[] | undefined, b: string[] | undefined): string[] | undefined {
  if (!a) return b;
  if (!b) return a;
  return a.filter((x) => b.includes(x));
}

/** Rótulo de uma regra de bloqueio (código conhecido, regra local ou texto do Prime). */
function rotuloRegra(regra: string): string {
  return (
    (ROTULOS_BLOQUEIO_PRIME as Record<string, string>)[regra] ??
    regra.charAt(0).toUpperCase() + regra.slice(1).replaceAll('_', ' ')
  );
}

function ordenar(linhas: LinhaBruta[], medida: 'valor' | 'quantidade') {
  return linhas.sort((a, b) => {
    const ma = String(a.mes ?? '');
    const mb = String(b.mes ?? '');
    if (ma !== mb) return ma < mb ? -1 : 1;
    return Number(b[medida]) - Number(a[medida]);
  });
}

/** Porta injetável do escopo (C4): o módulo liga ao `escopoDaSessao`; o teste troca por um dublê. */
export const ESCOPO_INDICADORES = Symbol('ESCOPO_INDICADORES');
export type PortaEscopoIndicadores = (usuario: Autenticado) => Escopo;

@Injectable()
export class IndicadoresService {
  constructor(
    private readonly repo: IndicadoresRepositorio,
    @Inject(ESCOPO_INDICADORES) private readonly escopo: PortaEscopoIndicadores,
  ) {}

  /** Período e filtros da query ∩ escopo da sessão. null = interseção vazia (sem linhas). */
  resolver(
    filtros: FiltrosPeriodo &
      Partial<Pick<FiltrosGastos, 'empresa' | 'cidade' | 'filialId' | 'departamento'>>,
    usuario: Autenticado,
  ): FiltrosSql | null {
    const escopo = this.escopo(usuario);
    const empresaIds = intersecao(
      filtros.empresa ? itensDaLista(filtros.empresa) : undefined,
      escopo.empresaIds,
    );
    const filialIds = intersecao(
      filtros.filialId ? [filtros.filialId] : undefined,
      escopo.filialIds,
    );
    const departamentoIds = intersecao(
      filtros.departamento ? [filtros.departamento] : undefined,
      escopo.departamentoIds,
    );
    if ([empresaIds, filialIds, departamentoIds].some((l) => l && l.length === 0)) return null;
    const fim = mesSeguinte(filtros.ate);
    return {
      inicio: new Date(`${filtros.de}-01T00:00:00${FUSO_CUIABA}`),
      fim: new Date(`${fim}-01T00:00:00${FUSO_CUIABA}`),
      competenciaDe: new Date(`${filtros.de}-01T00:00:00Z`),
      competenciaFim: new Date(`${fim}-01T00:00:00Z`),
      empresaIds,
      cidade: filtros.cidade,
      filialIds,
      departamentoIds,
    };
  }

  async gastos(filtros: FiltrosGastos, usuario: Autenticado) {
    const dims = itensDaLista<DimensaoGasto>(filtros.agrupar);
    const f = this.resolver(filtros, usuario);
    const vazio = {
      linhas: [] as LinhaBruta[],
      origem: { combustivel: 'prime' as const, manutencao: 'simulado', locacao: 'simulado' },
    };
    if (!f) return vazio;
    const planilha = await this.repo.origemPlanilha(f);
    const [combustivel, custos] = await Promise.all([
      this.repo.combustivel(dims, f),
      this.repo.custos(dims, f, planilha),
    ]);
    const campos = dims.flatMap((d) => CAMPOS_DIMENSAO[d]!);
    const porChave = new Map<string, LinhaBruta>();
    for (const l of [...combustivel, ...custos]) {
      const chave = JSON.stringify(campos.map((c) => l[c] ?? null));
      const atual = porChave.get(chave);
      if (!atual) {
        porChave.set(chave, {
          ...Object.fromEntries(campos.map((c) => [c, l[c] ?? null])),
          valor: Number(l.valor),
          litros: l.litros === null || l.litros === undefined ? null : Number(l.litros),
          quantidade:
            l.quantidade === null || l.quantidade === undefined ? null : Number(l.quantidade),
        });
        continue;
      }
      atual.valor = Number(atual.valor) + Number(l.valor);
      if (l.litros !== null && l.litros !== undefined)
        atual.litros = Number(atual.litros ?? 0) + Number(l.litros);
      if (l.quantidade !== null && l.quantidade !== undefined)
        atual.quantidade = Number(atual.quantidade ?? 0) + Number(l.quantidade);
    }
    const linhas = [...porChave.values()].map((l) => ({
      ...l,
      valor: arred(Number(l.valor), 2),
      litros: l.litros === null ? null : arred(Number(l.litros), 3),
    }));
    const origem = (sim: boolean): OrigemCusto => (sim ? 'planilha' : 'simulado');
    return {
      linhas: ordenar(linhas, 'valor'),
      origem: {
        combustivel: 'prime' as const,
        manutencao: origem(planilha.manutencao),
        locacao: origem(planilha.locacao),
      },
    };
  }

  async bloqueios(filtros: FiltrosBloqueios, usuario: Autenticado) {
    const dims = itensDaLista<DimensaoBloqueio>(filtros.agrupar);
    const f = this.resolver(filtros, usuario);
    if (!f) return { linhas: [] };
    const brutas = await this.repo.bloqueios(dims, f);
    const campos = dims.flatMap((d) => CAMPOS_DIMENSAO[d]!);
    const porChave = new Map<string, LinhaBruta>();
    const motivos = new Map<string, Map<string, number>>();
    for (const b of brutas) {
      const l: LinhaBruta = { ...b };
      if (dims.includes('regra')) {
        const regra =
          (b.codigoBloqueio as string | null) ||
          classificarBloqueioPrime(b.mensagemPrime as string | null)?.codigo ||
          'outro';
        l.regra = regra;
      }
      const chave = JSON.stringify(
        campos.filter((c) => c !== 'regraRotulo').map((c) => l[c] ?? null),
      );
      const atual: LinhaBruta = porChave.get(chave) ?? {
        ...Object.fromEntries(campos.map((c) => [c, l[c] ?? null])),
        quantidade: 0,
      };
      porChave.set(chave, atual);
      atual.quantidade = Number(atual.quantidade) + Number(b.quantidade);
      const motivo = (b.motivoRecusa as string | null) ?? (b.mensagemPrime as string | null);
      if (motivo) {
        const m = motivos.get(chave) ?? new Map<string, number>();
        m.set(motivo, (m.get(motivo) ?? 0) + Number(b.quantidade));
        motivos.set(chave, m);
      }
    }
    const linhas = [...porChave.entries()].map(([chave, l]) => {
      if (dims.includes('regra')) {
        const maisFrequente = [...(motivos.get(chave) ?? new Map<string, number>()).entries()].sort(
          (a, b) => b[1] - a[1],
        )[0]?.[0];
        l.regraRotulo =
          l.regra === 'outro' ? (maisFrequente ?? 'Outro motivo') : rotuloRegra(String(l.regra));
      }
      return l;
    });
    return { linhas: ordenar(linhas, 'quantidade') };
  }

  /** Base por empresa (card da diretoria e da gestão de frota). */
  async empresas(filtros: FiltrosPeriodo, usuario: Autenticado) {
    const f = this.resolver(filtros, usuario);
    const meses = mesesEntre(filtros.de, filtros.ate);
    if (!f) return { meses, empresas: [] };
    const empresas = await this.repo.empresas(f);
    return {
      meses,
      empresas: empresas.map((e) => ({
        ...e,
        gasto: arred(e.gasto, 2),
        mediaMensal: arred(e.gasto / meses, 2),
      })),
    };
  }

  /** Opções dos filtros (empresas, filiais, departamentos) dentro do escopo. */
  opcoes(usuario: Autenticado) {
    return this.repo.opcoes(this.escopo(usuario));
  }
}
