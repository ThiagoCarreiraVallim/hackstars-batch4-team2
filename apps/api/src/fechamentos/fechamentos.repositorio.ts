import type { Restricao } from '@frota/auth';
import {
  abastecimentos,
  empresas,
  fechamentosMensais,
  filiais,
  orcamentos,
  subunidades,
  veiculos,
  type Db,
} from '@frota/db';
import { intervaloDoMes } from '@frota/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, gte, inArray, lt, sql } from 'drizzle-orm';
import { condicaoDeArea } from '../comum/escopo-sql';
import { DB } from '../core/tokens';
import type {
  FilialFechamento,
  NovoRegistroFechamento,
  OrcamentoFilial,
  Pendencia,
  PrimeFilial,
  RegistroFechamento,
} from './fechamentos.schema';

export abstract class FechamentosRepositorio {
  abstract filiais(restricao: Restricao): Promise<FilialFechamento[]>;
  /** Abastecimentos aprovados no mês, pela filial do veículo. */
  abstract prime(mes: string, filialIds: string[]): Promise<PrimeFilial[]>;
  abstract orcamento(mes: string, filialIds: string[]): Promise<OrcamentoFilial[]>;
  abstract registros(mes: string, filialIds: string[]): Promise<RegistroFechamento[]>;
  /** Upsert pela chave mês × filial. */
  abstract salvar(r: NovoRegistroFechamento, agora: Date): Promise<RegistroFechamento>;
}

const competencia = (mes: string) => new Date(`${mes}-01T00:00:00Z`);

@Injectable()
export class FechamentosRepositorioDrizzle extends FechamentosRepositorio {
  constructor(@Inject(DB) private readonly db: Db) {
    super();
  }

  filiais(r: Restricao) {
    return this.db
      .select({
        id: filiais.id,
        nome: filiais.nome,
        cidade: filiais.cidade,
        empresaId: filiais.empresaId,
        empresa: empresas.nome,
      })
      .from(filiais)
      .leftJoin(empresas, eq(empresas.id, filiais.empresaId))
      .where(condicaoDeArea(r, { empresaId: filiais.empresaId, filialId: filiais.id }))
      .orderBy(asc(filiais.cidade), asc(filiais.nome));
  }

  async prime(mes: string, ids: string[]) {
    if (ids.length === 0) return [];
    const { inicio, fim } = intervaloDoMes(mes);
    const linhas = await this.db
      .select({
        filialId: sql<string>`${veiculos.filialId}`,
        valor: sql<string>`coalesce(sum(${abastecimentos.valor}), 0)`,
        abastecimentos: sql<number>`count(*)::int`,
      })
      .from(abastecimentos)
      .innerJoin(veiculos, eq(veiculos.id, abastecimentos.veiculoId))
      .where(
        and(
          inArray(veiculos.filialId, ids),
          eq(abastecimentos.status, 'aprovado'),
          gte(abastecimentos.ocorridoEm, inicio),
          lt(abastecimentos.ocorridoEm, fim),
        ),
      )
      .groupBy(veiculos.filialId);
    return linhas.map((l) => ({ ...l, valor: Number(l.valor) }));
  }

  async orcamento(mes: string, ids: string[]) {
    if (ids.length === 0) return [];
    return this.db
      .select({
        filialId: orcamentos.filialId,
        area: subunidades.nome,
        categoria: orcamentos.categoria,
        origem: orcamentos.origem,
        previsto: orcamentos.previsto,
        realizado: orcamentos.realizado,
      })
      .from(orcamentos)
      .innerJoin(subunidades, eq(subunidades.id, orcamentos.centroCustoId))
      .where(and(inArray(orcamentos.filialId, ids), eq(orcamentos.competencia, competencia(mes))))
      .orderBy(asc(subunidades.nome), asc(orcamentos.categoria));
  }

  async registros(mes: string, ids: string[]) {
    if (ids.length === 0) return [];
    const linhas = await this.db
      .select()
      .from(fechamentosMensais)
      .where(
        and(
          inArray(fechamentosMensais.filialId, ids),
          eq(fechamentosMensais.competencia, competencia(mes)),
        ),
      );
    return linhas.map((l) => this.registro(l));
  }

  async salvar(r: NovoRegistroFechamento, agora: Date) {
    const valores = {
      situacao: r.situacao,
      totalPrime: r.totalPrime,
      totalFaturas: r.totalFaturas,
      totalNotas: r.totalNotas,
      divergencias: r.divergencias,
      pdfSha256: r.sha256,
      assinadoPor: r.assinadoPor,
      assinadoEm: r.assinadoEm,
      atualizadoEm: agora,
    };
    const [linha] = await this.db
      .insert(fechamentosMensais)
      .values({
        ...valores,
        filialId: r.filialId,
        competencia: competencia(r.mes),
        criadoEm: agora,
      })
      .onConflictDoUpdate({
        target: [fechamentosMensais.competencia, fechamentosMensais.filialId],
        set: valores,
      })
      .returning();
    return this.registro(linha!);
  }

  private registro(l: typeof fechamentosMensais.$inferSelect): RegistroFechamento {
    return {
      id: l.id,
      filialId: l.filialId,
      mes: l.competencia.toISOString().slice(0, 7),
      situacao: l.situacao,
      totalPrime: l.totalPrime,
      totalFaturas: l.totalFaturas,
      totalNotas: l.totalNotas,
      divergencias: l.divergencias as Pendencia[],
      sha256: l.pdfSha256,
      assinadoPor: l.assinadoPor,
      assinadoEm: l.assinadoEm,
      enviadoEm: l.enviadoEm,
    };
  }
}
