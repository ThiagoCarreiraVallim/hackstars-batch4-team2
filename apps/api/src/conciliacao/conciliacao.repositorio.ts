import type { Restricao } from '@frota/auth';
import {
  abastecimentos,
  conciliacoesKm,
  departamentos,
  filiais,
  ordensServico,
  rastreamentosKm,
  registrosKm,
  veiculos,
  type Db,
} from '@frota/db';
import { intervaloDoMes } from '@frota/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, gte, inArray, isNotNull, lt, ne, sql } from 'drizzle-orm';
import { condicaoDeArea } from '../comum/escopo-sql';
import { DB } from '../core/tokens';
import type {
  AprovacaoConciliacao,
  DadosConciliacao,
  Hodometro,
  VeiculoConciliacao,
} from './conciliacao.schema';

export abstract class ConciliacaoRepositorio {
  /** Veículos não inativos da área. */
  abstract veiculos(restricao: Restricao): Promise<VeiculoConciliacao[]>;
  /** Km de cada fonte no mês (AAAA-MM) e as aprovações já feitas. */
  abstract dados(mes: string, veiculoIds: string[]): Promise<DadosConciliacao>;
  /** Upsert pela chave veículo × mês. */
  abstract aprovar(a: AprovacaoConciliacao, agora: Date): Promise<AprovacaoConciliacao>;
}

const competencia = (mes: string) => new Date(`${mes}-01T00:00:00Z`);
const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

@Injectable()
export class ConciliacaoRepositorioDrizzle extends ConciliacaoRepositorio {
  constructor(@Inject(DB) private readonly db: Db) {
    super();
  }

  veiculos(r: Restricao) {
    return this.db
      .select({
        id: veiculos.id,
        placa: veiculos.placa,
        empresaId: veiculos.empresaId,
        filialId: veiculos.filialId,
        filial: filiais.cidade,
        departamentoId: veiculos.departamentoId,
        departamento: departamentos.nome,
      })
      .from(veiculos)
      .leftJoin(filiais, eq(filiais.id, veiculos.filialId))
      .leftJoin(departamentos, eq(departamentos.id, veiculos.departamentoId))
      .where(
        and(
          ne(veiculos.situacao, 'inativo'),
          condicaoDeArea(r, {
            empresaId: veiculos.empresaId,
            filialId: veiculos.filialId,
            departamentoId: veiculos.departamentoId,
          }),
        ),
      )
      .orderBy(asc(veiculos.placa));
  }

  async dados(mes: string, ids: string[]): Promise<DadosConciliacao> {
    if (ids.length === 0)
      return { abastecido: [], informado: [], rastreado: [], faturado: [], aprovacoes: [] };
    const { inicio, fim } = intervaloDoMes(mes);
    const de = competencia(mes);
    const ate = new Date(Date.UTC(de.getUTCFullYear(), de.getUTCMonth() + 1, 1));

    const hodometro = (
      linhas: { veiculoId: string; minimo: unknown; maximo: unknown; leituras: number }[],
    ) =>
      linhas.map((l): Hodometro => ({
        veiculoId: l.veiculoId,
        minimo: Number(l.minimo),
        maximo: Number(l.maximo),
        leituras: l.leituras,
      }));

    const [abastecido, informado, rastreado, faturado, aprovacoes] = await Promise.all([
      this.db
        .select({
          veiculoId: abastecimentos.veiculoId,
          minimo: sql<number>`min(${abastecimentos.km})`,
          maximo: sql<number>`max(${abastecimentos.km})`,
          leituras: sql<number>`count(*)::int`,
        })
        .from(abastecimentos)
        .where(
          and(
            inArray(abastecimentos.veiculoId, ids),
            eq(abastecimentos.status, 'aprovado'),
            isNotNull(abastecimentos.km),
            gte(abastecimentos.ocorridoEm, inicio),
            lt(abastecimentos.ocorridoEm, fim),
          ),
        )
        .groupBy(abastecimentos.veiculoId),
      this.db
        .select({
          veiculoId: registrosKm.veiculoId,
          minimo: sql<number>`min(${registrosKm.km})`,
          maximo: sql<number>`max(${registrosKm.km})`,
          leituras: sql<number>`count(*)::int`,
        })
        .from(registrosKm)
        .where(
          and(
            inArray(registrosKm.veiculoId, ids),
            inArray(registrosKm.fonte, ['texto', 'foto', 'checklist', 'manual']),
            ne(registrosKm.revisao, 'recusado'),
            gte(registrosKm.registradoEm, inicio),
            lt(registrosKm.registradoEm, fim),
          ),
        )
        .groupBy(registrosKm.veiculoId),
      this.db
        .select({
          veiculoId: rastreamentosKm.veiculoId,
          km: sql<number>`coalesce(sum(${rastreamentosKm.kmRodado}), 0)::int`,
          fontes: sql<string[]>`array_agg(distinct ${rastreamentosKm.fonte}::text)`,
          importadoEm: sql<Date | null>`max(${rastreamentosKm.criadoEm})`,
        })
        .from(rastreamentosKm)
        .where(
          and(
            inArray(rastreamentosKm.veiculoId, ids),
            gte(rastreamentosKm.data, de),
            lt(rastreamentosKm.data, ate),
          ),
        )
        .groupBy(rastreamentosKm.veiculoId),
      this.db
        .select({
          veiculoId: sql<string>`${ordensServico.veiculoId}`,
          km: sql<number>`coalesce(sum(${ordensServico.kmFaturado}), 0)::int`,
          ordens: sql<number>`count(*)::int`,
        })
        .from(ordensServico)
        .where(
          and(
            inArray(ordensServico.veiculoId, ids),
            eq(ordensServico.tipo, 'servico_cliente'),
            ne(ordensServico.situacao, 'cancelada'),
            isNotNull(ordensServico.kmFaturado),
            gte(ordensServico.abertaEm, inicio),
            lt(ordensServico.abertaEm, fim),
          ),
        )
        .groupBy(ordensServico.veiculoId),
      this.db
        .select()
        .from(conciliacoesKm)
        .where(and(inArray(conciliacoesKm.veiculoId, ids), eq(conciliacoesKm.competencia, de))),
    ]);

    return {
      abastecido: hodometro(abastecido),
      informado: hodometro(informado),
      rastreado: rastreado.map((r) => ({
        ...r,
        fontes: r.fontes ?? [],
        importadoEm: r.importadoEm ? new Date(r.importadoEm) : null,
      })),
      faturado,
      aprovacoes: aprovacoes.map((a) => this.aprovacao(a)),
    };
  }

  async aprovar(a: AprovacaoConciliacao, agora: Date) {
    const valores = {
      kmAbastecido: a.kmAbastecido,
      kmRastreado: a.kmRastreado,
      kmFaturado: a.kmFaturado,
      maiorDesvioPct: a.maiorDesvioPct,
      justificativa: a.justificativa,
      aprovadoPor: a.aprovadoPor,
      aprovadoEm: a.aprovadoEm,
      atualizadoEm: agora,
    };
    const [linha] = await this.db
      .insert(conciliacoesKm)
      .values({
        ...valores,
        veiculoId: a.veiculoId,
        competencia: competencia(a.mes),
        criadoEm: agora,
      })
      .onConflictDoUpdate({
        target: [conciliacoesKm.veiculoId, conciliacoesKm.competencia],
        set: valores,
      })
      .returning();
    return this.aprovacao(linha!);
  }

  private aprovacao(l: typeof conciliacoesKm.$inferSelect): AprovacaoConciliacao {
    return {
      veiculoId: l.veiculoId,
      mes: l.competencia.toISOString().slice(0, 7),
      kmAbastecido: l.kmAbastecido,
      kmRastreado: l.kmRastreado,
      kmFaturado: l.kmFaturado,
      maiorDesvioPct: num(l.maiorDesvioPct),
      justificativa: l.justificativa,
      aprovadoPor: l.aprovadoPor,
      aprovadoEm: l.aprovadoEm,
    };
  }
}
