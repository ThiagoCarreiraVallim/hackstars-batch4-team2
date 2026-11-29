import { META_CHECKLIST_PADRAO, percentualDaMeta, resolverMeta } from '@frota/domain';
import { Injectable } from '@nestjs/common';
import { AbastecimentosService } from '../abastecimentos/abastecimentos.service';
import { escopoDaSessao } from '../auth/escopo';
import { atorId, type Autenticado } from '../auth/usuario-atual';
import { mesSeguinte } from '../comum/consulta';
import { AuditoriaService } from '../core/auditoria.service';
import { FonteGastos, type LinhaGastos } from './gastos.port';
import { checklistsPorVeiculo, inicioLeituraEntregas, somarChecklists } from './indicadores';
import { MetasRepositorio } from './metas.repositorio';
import type {
  DefinirMeta,
  FiltrosMetas,
  FiltrosResultado,
  LinhaResultado,
  MetaResposta,
  RespostaResultado,
} from './metas.schema';
import { chaveMes, recorteDoMes, resolverRecorte, type Recorte } from './recorte';

const r2 = (n: number) => Math.round(n * 100) / 100;
const DIA_MS = 86_400_000;
export const SEM_DEPARTAMENTO = 'Sem departamento';

const comoData = (dia: string) => new Date(`${dia}T00:00:00Z`);

@Injectable()
export class MetasService {
  constructor(
    private readonly repo: MetasRepositorio,
    private readonly gastos: FonteGastos,
    private readonly abastecimentos: AbastecimentosService,
    private readonly auditoria: AuditoriaService,
  ) {}

  /** Metas cadastradas; o escopo da sessão (C4) corta as de filiais fora dele. */
  async listar(f: FiltrosMetas, usuario: Autenticado): Promise<MetaResposta[]> {
    const { filialIds } = escopoDaSessao(usuario);
    const linhas = await this.repo.listar(f);
    return filialIds ? linhas.filter((m) => !m.filialId || filialIds.includes(m.filialId)) : linhas;
  }

  async definir(dados: DefinirMeta, usuario: Autenticado, agora = new Date()) {
    const antes = await this.repo.porChave(
      dados.filialId,
      dados.departamentoId,
      dados.competenciaInicio,
    );
    const depois = await this.repo.salvar(dados, atorId(usuario), agora);
    await this.auditoria.registrar({
      atorId: atorId(usuario),
      acao: 'meta.definida',
      entidade: 'meta',
      entidadeId: depois.id,
      dados: { antes, depois },
    });
    return depois;
  }

  async resultado(
    f: FiltrosResultado,
    usuario: Autenticado,
    agora = new Date(),
  ): Promise<RespostaResultado> {
    return this.resultadoDoRecorte(resolverRecorte(f, escopoDaSessao(usuario), agora), agora);
  }

  /** Linhas filial × departamento × mês com meta e realizado. */
  async resultadoDoRecorte(recorte: Recorte, agora = new Date()): Promise<RespostaResultado> {
    if (recorte.vazio) {
      return {
        linhas: [],
        origem: { combustivel: 'prime', manutencao: 'simulado', locacao: 'simulado' },
        simulado: false,
      };
    }
    const [filiais, departamentos, veiculos, metas, gastos] = await Promise.all([
      this.repo.filiais(recorte),
      this.repo.departamentos(),
      this.repo.veiculos(recorte),
      this.repo.listar({}),
      this.gastos.gastos(recorte, ['mes', 'filial', 'departamento', 'categoria', 'combustivel']),
    ]);
    const idsFilial = new Set(filiais.map((fl) => fl.id));
    const doRecorte = veiculos.filter((v) => idsFilial.has(v.filialId));
    const ids = doRecorte.map((v) => v.id);
    const [entregas, kmPorMes] = await Promise.all([
      this.repo.entregasChecklist(ids, inicioLeituraEntregas(recorte.inicio), recorte.fim),
      this.kmPorMes(recorte, new Set(ids)),
    ]);
    const metasVigentes = metas.map((m) => ({
      ...m,
      competenciaInicio: comoData(m.competenciaInicio),
    }));
    const nomeDep = new Map(departamentos.map((d) => [d.id, d.nome]));
    const chavePar = (filialId: string, dep: string | null) => `${filialId}|${dep ?? ''}`;

    // pares filial × departamento: os da frota e os que tiveram gasto
    const pares = new Map<string, { filialId: string; departamentoId: string | null }>();
    for (const v of doRecorte) {
      pares.set(chavePar(v.filialId, v.departamentoId), {
        filialId: v.filialId,
        departamentoId: v.departamentoId,
      });
    }
    for (const g of gastos.linhas) {
      if (!g.filial || !idsFilial.has(g.filial)) continue;
      pares.set(chavePar(g.filial, g.departamento ?? null), {
        filialId: g.filial,
        departamentoId: g.departamento ?? null,
      });
    }
    const veiculosDoPar = new Map<string, string[]>();
    for (const v of doRecorte) {
      const k = chavePar(v.filialId, v.departamentoId);
      veiculosDoPar.set(k, [...(veiculosDoPar.get(k) ?? []), v.id]);
    }
    const gastosDe = new Map<string, LinhaGastos[]>();
    for (const g of gastos.linhas) {
      const k = `${chavePar(g.filial ?? '', g.departamento ?? null)}|${g.mes}`;
      gastosDe.set(k, [...(gastosDe.get(k) ?? []), g]);
    }

    const linhas: LinhaResultado[] = [];
    for (const mes of recorte.meses) {
      const doMes = recorteDoMes(recorte, mes);
      const checklists = checklistsPorVeiculo(ids, entregas, {
        inicio: doMes.inicio,
        fim: doMes.fim,
        agora,
      });
      const km = kmPorMes.get(chaveMes(mes)) ?? new Map<string, number>();
      for (const [k, par] of pares) {
        const filial = filiais.find((fl) => fl.id === par.filialId)!;
        const meta = resolverMeta(metasVigentes, {
          filialId: par.filialId,
          departamentoId: par.departamentoId,
          competencia: mes,
        });
        const g = gastosDe.get(`${k}|${chaveMes(mes)}`) ?? [];
        const comb = g.filter((x) => x.categoria === 'combustivel');
        const litros = r2(comb.reduce((s, x) => s + (x.litros ?? 0), 0));
        const gastoComb = r2(comb.reduce((s, x) => s + x.valor, 0));
        const manut = r2(
          g.filter((x) => x.categoria === 'manutencao').reduce((s, x) => s + x.valor, 0),
        );
        const porTipo: Record<string, number> = {};
        for (const x of comb) {
          const tipo = x.combustivel ?? 'outro';
          porTipo[tipo] = r2((porTipo[tipo] ?? 0) + (x.litros ?? 0));
        }
        const vs = veiculosDoPar.get(k) ?? [];
        const kmPar = vs.reduce((s, id) => s + (km.get(id) ?? 0), 0);
        const gastoKm = r2(gastoComb + manut);
        const custoKm = kmPar > 0 ? r2(gastoKm / kmPar) : null;
        const ch = somarChecklists(checklists, vs);
        linhas.push({
          filialId: par.filialId,
          filial: filial.cidade,
          empresa: filial.empresa,
          cidade: filial.cidade,
          departamentoId: par.departamentoId,
          departamento: par.departamentoId
            ? (nomeDep.get(par.departamentoId) ?? SEM_DEPARTAMENTO)
            : SEM_DEPARTAMENTO,
          mes: chaveMes(mes),
          combustivel: {
            metaL: meta?.combustivelLitrosMes ?? null,
            realizadoL: litros,
            gasto: gastoComb,
            pct: percentualDaMeta(litros, meta?.combustivelLitrosMes),
            porTipo,
          },
          manutencao: {
            meta: meta?.manutencaoReaisMes ?? null,
            realizado: manut,
            pct: percentualDaMeta(manut, meta?.manutencaoReaisMes),
          },
          custoKm: {
            meta: meta?.custoKmReais ?? null,
            realizado: custoKm,
            pct: percentualDaMeta(custoKm, meta?.custoKmReais),
            km: kmPar,
            gasto: gastoKm,
          },
          checklists: {
            metaPct: meta?.checklistEmDiaPct ?? META_CHECKLIST_PADRAO,
            emDiaPct: ch.total ? Math.round((ch.emDia / ch.total) * 100) : null,
            emDia: ch.emDia,
            total: ch.total,
          },
        });
      }
    }
    linhas.sort(
      (a, b) =>
        a.mes.localeCompare(b.mes) ||
        a.filial.localeCompare(b.filial) ||
        (a.departamento ?? '').localeCompare(b.departamento ?? ''),
    );
    return { linhas, origem: gastos.origem, simulado: !!gastos.simulado };
  }

  /** Km rodados por veículo em cada mês (consumo calculado dos abastecimentos do Prime). */
  private async kmPorMes(recorte: Recorte, veiculos: Set<string>) {
    const unicaFilial = recorte.filialIds?.length === 1 ? recorte.filialIds[0] : undefined;
    const unicaEmpresa = recorte.empresaIds?.length === 1 ? recorte.empresaIds[0] : undefined;
    const porMes = await Promise.all(
      recorte.meses.map(async (mes) => {
        const consumo = await this.abastecimentos.consumo({
          desde: mes,
          ate: new Date(mesSeguinte(mes).getTime() - DIA_MS),
          filialId: unicaFilial,
          empresaId: unicaEmpresa,
        });
        const km = new Map<string, number>();
        for (const c of consumo) {
          if (veiculos.has(c.veiculoId) && c.kmRodado) km.set(c.veiculoId, c.kmRodado);
        }
        return [chaveMes(mes), km] as const;
      }),
    );
    return new Map(porMes);
  }
}
