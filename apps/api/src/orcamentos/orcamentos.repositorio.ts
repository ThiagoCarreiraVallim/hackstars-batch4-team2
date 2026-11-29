import type { Restricao } from '@frota/auth';
import { filiais, orcamentos, subunidades, type Db } from '@frota/db';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, gte, lt, lte } from 'drizzle-orm';
import { SEM_RESTRICAO, condicaoDeArea } from '../comum/escopo-sql';
import { DB } from '../core/tokens';
import type {
  AtualizarOrcamento,
  FiltrosOrcamento,
  LinhaOrcamentoResposta,
  SalvarOrcamento,
} from './orcamentos.schema';

/** `restricao` = filtro de empresa/filial já cruzado com a área da sessão (C4). */
export type ListarOrcamento = FiltrosOrcamento & { ano: number; restricao?: Restricao };

export abstract class OrcamentosRepositorio {
  abstract listar(filtros: ListarOrcamento): Promise<LinhaOrcamentoResposta[]>;
  abstract porId(id: string): Promise<LinhaOrcamentoResposta | null>;
  /** Upsert pela chave filial × área × categoria × origem × mês. */
  abstract salvar(
    dados: SalvarOrcamento,
    atorId: string,
    agora: Date,
  ): Promise<LinhaOrcamentoResposta>;
  abstract atualizar(
    id: string,
    dados: AtualizarOrcamento,
    atorId: string,
    agora: Date,
  ): Promise<LinhaOrcamentoResposta | null>;
}

@Injectable()
export class OrcamentosRepositorioDrizzle extends OrcamentosRepositorio {
  constructor(@Inject(DB) private readonly db: Db) {
    super();
  }

  private async consulta(onde: ReturnType<typeof and>) {
    const linhas = await this.db
      .select({ o: orcamentos, filial: filiais.cidade, area: subunidades.nome })
      .from(orcamentos)
      .innerJoin(filiais, eq(filiais.id, orcamentos.filialId))
      .innerJoin(subunidades, eq(subunidades.id, orcamentos.centroCustoId))
      .where(onde)
      .orderBy(asc(orcamentos.competencia), asc(subunidades.nome), asc(orcamentos.categoria));
    return linhas.map(({ o, filial, area }): LinhaOrcamentoResposta => ({
      id: o.id,
      empresaId: o.empresaId,
      filialId: o.filialId,
      filial,
      centroCustoId: o.centroCustoId,
      area,
      categoria: o.categoria,
      origem: o.origem,
      competencia: o.competencia.toISOString().slice(0, 7),
      previsto: o.previsto,
      realizado: o.realizado,
      importacaoId: o.importacaoId,
      simulado: o.simulado,
    }));
  }

  listar(f: ListarOrcamento) {
    return this.consulta(
      and(
        gte(orcamentos.competencia, new Date(Date.UTC(f.ano, 0, 1))),
        lt(orcamentos.competencia, new Date(Date.UTC(f.ano + 1, 0, 1))),
        f.deMes ? gte(orcamentos.competencia, f.deMes) : undefined,
        f.ateMes ? lte(orcamentos.competencia, f.ateMes) : undefined,
        condicaoDeArea(f.restricao ?? SEM_RESTRICAO, {
          empresaId: filiais.empresaId,
          filialId: orcamentos.filialId,
        }),
        f.empresaId ? eq(filiais.empresaId, f.empresaId) : undefined,
        f.filialId ? eq(orcamentos.filialId, f.filialId) : undefined,
        f.centroCustoId ? eq(orcamentos.centroCustoId, f.centroCustoId) : undefined,
        f.categoria ? eq(orcamentos.categoria, f.categoria) : undefined,
        f.origem ? eq(orcamentos.origem, f.origem) : undefined,
      ),
    );
  }

  async porId(id: string) {
    const [l] = await this.consulta(and(eq(orcamentos.id, id)));
    return l ?? null;
  }

  async salvar(d: SalvarOrcamento, atorId: string, agora: Date) {
    const [filial] = await this.db
      .select({ empresaId: filiais.empresaId })
      .from(filiais)
      .where(eq(filiais.id, d.filialId));
    const [linha] = await this.db
      .insert(orcamentos)
      .values({
        ...d,
        empresaId: filial?.empresaId ?? null,
        atualizadoPor: atorId,
        criadoEm: agora,
        atualizadoEm: agora,
      })
      .onConflictDoUpdate({
        target: [
          orcamentos.filialId,
          orcamentos.centroCustoId,
          orcamentos.categoria,
          orcamentos.origem,
          orcamentos.competencia,
        ],
        set: {
          previsto: d.previsto,
          ...(d.realizado !== undefined && { realizado: d.realizado }),
          atualizadoPor: atorId,
          atualizadoEm: agora,
        },
      })
      .returning({ id: orcamentos.id });
    return (await this.porId(linha!.id))!;
  }

  async atualizar(id: string, dados: AtualizarOrcamento, atorId: string, agora: Date) {
    const [linha] = await this.db
      .update(orcamentos)
      .set({ ...dados, atualizadoPor: atorId, atualizadoEm: agora })
      .where(eq(orcamentos.id, id))
      .returning({ id: orcamentos.id });
    return linha ? this.porId(id) : null;
  }
}
