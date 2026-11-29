import { Injectable, NotFoundException } from '@nestjs/common';
import {
  AGORA,
  FILIAIS,
  META_CHECKLIST,
  gerarBloqueios,
  gerarLinhas,
  gerarSerie,
  somar,
  tomMeta,
} from './relatorios.mock';
import { PERIODOS, type Cabecalho, type FiltrosRelatorio } from './relatorios.schema';

/** Relatórios com dados fictícios. Troque por consultas ao banco quando houver os dados. */
@Injectable()
export class RelatoriosService {
  private base(f: FiltrosRelatorio) {
    if (f.filial && !FILIAIS.some(([cidade]) => cidade === f.filial))
      throw new NotFoundException(`Filial "${f.filial}" não encontrada.`);
    const linhas = gerarLinhas(f.periodo, f.filial);
    const cabecalho: Cabecalho = {
      periodo: f.periodo,
      rotuloPeriodo: PERIODOS.find((p) => p.id === f.periodo)!.descricao,
      filial: f.filial ?? null,
      geradoEm: AGORA.toISOString(),
      simulado: true,
    };
    return { cabecalho, linhas, total: somar(linhas) };
  }

  gastos(f: FiltrosRelatorio) {
    const { cabecalho, total } = this.base(f);
    const { combustivel, manutencao, locacao, gasto } = total;
    const parte = (v: number) => (gasto ? v / gasto : 0);
    return {
      ...cabecalho,
      total: { combustivel, manutencao, locacao, gasto },
      participacao: {
        combustivel: parte(combustivel),
        manutencao: parte(manutencao),
        locacao: parte(locacao),
      },
      serie: gerarSerie(total, f.periodo),
    };
  }

  filiais(f: FiltrosRelatorio) {
    const { cabecalho, linhas, total } = this.base(f);
    return { ...cabecalho, total, filiais: linhas };
  }

  metas(f: FiltrosRelatorio) {
    const { cabecalho, linhas, total } = this.base(f);
    const parte = (v: number) => (total.gasto ? v / total.gasto : 0);
    // A meta é definida sobre o gasto total; a de cada categoria segue a participação dela.
    const indicador = (realizado: number, meta: number) => ({
      realizado,
      meta,
      pctMeta: meta ? realizado / meta : 0,
      tom: tomMeta(meta ? realizado / meta : 0),
    });
    const metaComb = total.meta * parte(total.combustivel);
    const metaManut = total.meta * parte(total.manutencao);
    return {
      ...cabecalho,
      gastos: indicador(total.gasto, total.meta),
      combustivel: indicador(total.combustivel, metaComb),
      manutencao: indicador(total.manutencao, metaManut),
      custoKm: { ...indicador(total.custoKm, total.metaCustoKm), km: total.km },
      checklistEmDia: {
        realizado: total.checklistEmDia,
        meta: META_CHECKLIST,
        atingiu: total.checklistEmDia >= META_CHECKLIST,
        veiculos: total.veiculos,
      },
      filiais: linhas.map((l) => ({
        filial: l.filial,
        gasto: l.gasto,
        meta: l.meta,
        pctMeta: l.pctMeta,
        tom: l.tom,
        custoKm: l.custoKm,
        checklistEmDia: l.checklistEmDia,
      })),
    };
  }

  bloqueios(f: FiltrosRelatorio) {
    const { cabecalho, linhas } = this.base(f);
    const lista = gerarBloqueios(linhas, f.periodo);
    const porMotivo = new Map<string, number>();
    for (const b of lista) porMotivo.set(b.motivo, (porMotivo.get(b.motivo) ?? 0) + 1);
    return {
      ...cabecalho,
      total: lista.length,
      aindaBloqueados: lista.filter((b) => !b.liberadoEm).length,
      horasMedias: lista.length
        ? Math.round((lista.reduce((t, b) => t + b.horas, 0) / lista.length) * 10) / 10
        : 0,
      porMotivo: [...porMotivo]
        .map(([motivo, total]) => ({ motivo, total }))
        .sort((a, b) => b.total - a.total),
      bloqueios: lista,
    };
  }
}
