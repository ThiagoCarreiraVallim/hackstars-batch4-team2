import { excessoEmReais, percentualDaMeta } from '@frota/domain';
import { ForbiddenException, Injectable } from '@nestjs/common';
import { escopoDaSessao } from '../auth/escopo';
import { DESENVOLVIMENTO, type Autenticado } from '../auth/usuario-atual';
import { FonteGastos, type LinhaGastos } from '../metas/gastos.port';
import type { LinhaResultado } from '../metas/metas.schema';
import { MetasService } from '../metas/metas.service';
import { chaveMes, periodoAnterior, resolverRecorte, type Recorte } from '../metas/recorte';
import { NotaFrotaService } from '../nota-frota/nota-frota.service';
import type { FilialRanking, FiltrosDiretoria } from './diretoria.schema';

const PAPEIS = new Set(['diretoria', 'gestao_frota']);
export const MSG_SEM_PERFIL = 'Seu perfil não vê a visão da diretoria.';

/** Diretoria e gestão de frota (e a sessão de dev, com AUTH_DISABLED). */
export function podeVerDiretoria(u: Autenticado): boolean {
  return u === DESENVOLVIMENTO || u.papeis.some((p) => PAPEIS.has(p));
}

const r2 = (n: number) => Math.round(n * 100) / 100;
const r1 = (n: number) => Math.round(n * 10) / 10;

export interface ResultadoFilial {
  filialId: string;
  filial: string;
  empresa: string | null;
  combustivelPct: number | null;
  manutencaoPct: number | null;
  excessoMetaReais: number;
}

/** Como o `filStats` do protótipo: % da meta no período e o excesso em R$ por filial. */
export function resultadoPorFilial(linhas: readonly LinhaResultado[]): ResultadoFilial[] {
  const grupos = new Map<string, LinhaResultado[]>();
  for (const l of linhas) grupos.set(l.filialId, [...(grupos.get(l.filialId) ?? []), l]);
  return [...grupos].map(([filialId, ls]) => {
    const comb = ls.filter((l) => l.combustivel.metaL !== null);
    const man = ls.filter((l) => l.manutencao.meta !== null);
    const combustivelPct = percentualDaMeta(
      comb.reduce((s, l) => s + l.combustivel.realizadoL, 0),
      comb.reduce((s, l) => s + l.combustivel.metaL!, 0),
    );
    const manutRealizado = man.reduce((s, l) => s + l.manutencao.realizado, 0);
    const manutencaoPct = percentualDaMeta(
      manutRealizado,
      man.reduce((s, l) => s + l.manutencao.meta!, 0),
    );
    const excesso =
      excessoEmReais({
        gasto: comb.reduce((s, l) => s + l.combustivel.gasto, 0),
        pct: combustivelPct,
      }) + excessoEmReais({ gasto: manutRealizado, pct: manutencaoPct });
    return {
      filialId,
      filial: ls[0]!.filial,
      empresa: ls[0]!.empresa,
      combustivelPct,
      manutencaoPct,
      excessoMetaReais: r2(excesso),
    };
  });
}

const somaValor = (ls: readonly LinhaGastos[]) => r2(ls.reduce((s, l) => s + l.valor, 0));

@Injectable()
export class DiretoriaService {
  constructor(
    private readonly metas: MetasService,
    private readonly notas: NotaFrotaService,
    private readonly gastos: FonteGastos,
  ) {}

  private recorte(f: FiltrosDiretoria, usuario: Autenticado, agora: Date): Recorte {
    if (!podeVerDiretoria(usuario)) throw new ForbiddenException(MSG_SEM_PERFIL);
    return resolverRecorte(f, escopoDaSessao(usuario), agora);
  }

  /** Filiais da melhor para a pior nota, com gasto e excesso sobre a meta. */
  private async montarRanking(recorte: Recorte, agora: Date) {
    const [resultado, notas, porFilial] = await Promise.all([
      this.metas.resultadoDoRecorte(recorte, agora),
      this.notas.porFilial(recorte, agora),
      this.gastos.gastos(recorte, ['filial']),
    ]);
    const stats = resultadoPorFilial(resultado.linhas);
    const ranking: FilialRanking[] = notas.filiais.map((n, i) => ({
      posicao: i + 1,
      filialId: n.filialId,
      filial: n.filial,
      cidade: n.cidade,
      empresaId: n.empresaId,
      empresa: n.empresa,
      nota: n.nota!,
      faixa: n.faixa,
      gasto: somaValor(porFilial.linhas.filter((l) => l.filial === n.filialId)),
      excessoMetaReais: stats.find((s) => s.filialId === n.filialId)?.excessoMetaReais ?? 0,
    }));
    return { ranking, stats, resultado };
  }

  async ranking(f: FiltrosDiretoria, usuario: Autenticado, agora = new Date()) {
    const recorte = this.recorte(f, usuario, agora);
    const { ranking } = await this.montarRanking(recorte, agora);
    return {
      itens: ranking,
      diferencaMelhorPior: ranking.length ? r1(ranking[0]!.nota - ranking.at(-1)!.nota) : null,
    };
  }

  async resumo(f: FiltrosDiretoria, usuario: Autenticado, agora = new Date()) {
    const recorte = this.recorte(f, usuario, agora);
    const [{ ranking, stats, resultado }, mensal, anterior] = await Promise.all([
      this.montarRanking(recorte, agora),
      this.gastos.gastos(recorte, ['mes', 'categoria']),
      this.gastos.gastos(periodoAnterior(recorte), ['categoria']),
    ]);
    const gastoTotal = somaValor(mensal.linhas);
    const gastoAnterior = somaValor(anterior.linhas);
    const notaMedia = ranking.length
      ? r1(ranking.reduce((s, r) => s + r.nota, 0) / ranking.length)
      : null;
    const porEmpresa = new Map<string, FilialRanking[]>();
    for (const r of ranking) {
      const k = r.empresaId ?? 'sem_empresa';
      porEmpresa.set(k, [...(porEmpresa.get(k) ?? []), r]);
    }
    const piores = ranking.slice(Math.max(3, ranking.length - 3)).reverse();
    return {
      gastoTotal,
      gastoPeriodoAnterior: gastoAnterior,
      variacaoPct:
        gastoAnterior > 0 ? r1(((gastoTotal - gastoAnterior) / gastoAnterior) * 100) : null,
      excessoMetaReais: r2(stats.reduce((s, x) => s + x.excessoMetaReais, 0)),
      notaMedia,
      filiais: ranking.length,
      gastoMensal: recorte.meses.map((m) => {
        const k = chaveMes(m);
        const doMes = mensal.linhas.filter((l) => l.mes === k);
        const de = (c: string) => somaValor(doMes.filter((l) => l.categoria === c));
        return {
          mes: k,
          combustivel: de('combustivel'),
          manutencao: de('manutencao'),
          locacao: de('locacao'),
        };
      }),
      porEmpresa: [...porEmpresa].map(([empresaId, rs]) => ({
        empresaId: empresaId === 'sem_empresa' ? null : empresaId,
        empresa: rs[0]!.empresa ?? 'Sem empresa',
        filiais: rs.length,
        gasto: r2(rs.reduce((s, r) => s + r.gasto, 0)),
        excessoMetaReais: r2(rs.reduce((s, r) => s + r.excessoMetaReais, 0)),
        notaMedia: r1(rs.reduce((s, r) => s + r.nota, 0) / rs.length),
      })),
      melhores: ranking.slice(0, 3),
      piores,
      ondeEconomizar: stats
        .filter((s) => s.excessoMetaReais > 0)
        .sort((a, b) => b.excessoMetaReais - a.excessoMetaReais)
        .slice(0, 3),
      origem: mensal.origem,
      simulado: !!mensal.simulado || resultado.simulado,
    };
  }
}
