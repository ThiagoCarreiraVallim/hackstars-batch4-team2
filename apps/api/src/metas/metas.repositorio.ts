import { checklists, departamentos, empresas, filiais, metas, veiculos, type Db } from '@frota/db';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, gte, inArray, isNull, lt, ne, or } from 'drizzle-orm';
import { dataIso } from '../comum/consulta';
import { DB } from '../core/tokens';
import type { DefinirMeta, FiltrosMetas, MetaResposta } from './metas.schema';
import type { Recorte } from './recorte';

export interface FilialIndicador {
  id: string;
  nome: string;
  cidade: string;
  empresaId: string | null;
  empresa: string | null;
}

export interface VeiculoIndicador {
  id: string;
  filialId: string;
  departamentoId: string | null;
}

export interface EntregaChecklist {
  veiculoId: string;
  em: Date;
}

export abstract class MetasRepositorio {
  abstract listar(filtros: FiltrosMetas): Promise<MetaResposta[]>;
  abstract porChave(
    filialId: string | null,
    departamentoId: string | null,
    competenciaInicio: Date,
  ): Promise<MetaResposta | null>;
  /** Upsert pela chave (filial, departamento, competência). */
  abstract salvar(dados: DefinirMeta, ator: string, agora: Date): Promise<MetaResposta>;
  abstract filiais(recorte: Recorte): Promise<FilialIndicador[]>;
  abstract departamentos(): Promise<{ id: string; nome: string }[]>;
  /** Veículos não inativos do recorte. */
  abstract veiculos(recorte: Recorte): Promise<VeiculoIndicador[]>;
  /** Checklists não recusados dos veículos, criados em [desde, ate). */
  abstract entregasChecklist(
    veiculoIds: string[],
    desde: Date,
    ate: Date,
  ): Promise<EntregaChecklist[]>;
}

const colunas = {
  id: metas.id,
  filialId: metas.filialId,
  filial: filiais.cidade,
  departamentoId: metas.departamentoId,
  departamento: departamentos.nome,
  competenciaInicio: metas.competenciaInicio,
  combustivelLitrosMes: metas.combustivelLitrosMes,
  manutencaoReaisMes: metas.manutencaoReaisMes,
  custoKmReais: metas.custoKmReais,
  checklistEmDiaPct: metas.checklistEmDiaPct,
  atualizadoPor: metas.atualizadoPor,
  atualizadoEm: metas.atualizadoEm,
  simulado: metas.simulado,
};

type LinhaMeta = Omit<MetaResposta, 'competenciaInicio' | 'padrao'> & { competenciaInicio: Date };

export const paraResposta = (l: LinhaMeta): MetaResposta => ({
  ...l,
  competenciaInicio: dataIso(l.competenciaInicio)!,
  padrao: l.filialId === null && l.departamentoId === null,
});

const doRecorte = (r: Recorte) =>
  and(
    r.empresaIds ? inArray(filiais.empresaId, r.empresaIds) : undefined,
    r.filialIds ? inArray(filiais.id, r.filialIds) : undefined,
    r.cidade ? eq(filiais.cidade, r.cidade) : undefined,
  );

@Injectable()
export class MetasRepositorioDrizzle extends MetasRepositorio {
  constructor(@Inject(DB) private readonly db: Db) {
    super();
  }

  private consulta() {
    return this.db
      .select(colunas)
      .from(metas)
      .leftJoin(filiais, eq(filiais.id, metas.filialId))
      .leftJoin(departamentos, eq(departamentos.id, metas.departamentoId));
  }

  async listar(f: FiltrosMetas) {
    const linhas = await this.consulta()
      .where(
        and(
          eq(metas.ativo, true),
          f.filialId ? or(eq(metas.filialId, f.filialId), isNull(metas.filialId)) : undefined,
          f.departamentoId
            ? or(eq(metas.departamentoId, f.departamentoId), isNull(metas.departamentoId))
            : undefined,
        ),
      )
      .orderBy(asc(metas.competenciaInicio));
    return linhas.map(paraResposta);
  }

  async porChave(filialId: string | null, departamentoId: string | null, competencia: Date) {
    const [linha] = await this.consulta().where(
      and(
        filialId ? eq(metas.filialId, filialId) : isNull(metas.filialId),
        departamentoId ? eq(metas.departamentoId, departamentoId) : isNull(metas.departamentoId),
        eq(metas.competenciaInicio, competencia),
      ),
    );
    return linha ? paraResposta(linha) : null;
  }

  async salvar(d: DefinirMeta, ator: string, agora: Date) {
    const valores = {
      combustivelLitrosMes: d.combustivelLitrosMes,
      manutencaoReaisMes: d.manutencaoReaisMes,
      custoKmReais: d.custoKmReais,
      checklistEmDiaPct: d.checklistEmDiaPct,
      ativo: true,
      atualizadoPor: ator,
      simulado: false,
      atualizadoEm: agora,
    };
    await this.db
      .insert(metas)
      .values({
        filialId: d.filialId,
        departamentoId: d.departamentoId,
        competenciaInicio: d.competenciaInicio,
        ...valores,
      })
      .onConflictDoUpdate({
        target: [metas.filialId, metas.departamentoId, metas.competenciaInicio],
        set: valores,
      });
    return (await this.porChave(d.filialId, d.departamentoId, d.competenciaInicio))!;
  }

  filiais(r: Recorte) {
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
      .where(doRecorte(r))
      .orderBy(asc(filiais.cidade));
  }

  departamentos() {
    return this.db
      .select({ id: departamentos.id, nome: departamentos.nome })
      .from(departamentos)
      .orderBy(asc(departamentos.nome));
  }

  veiculos(r: Recorte) {
    return this.db
      .select({
        id: veiculos.id,
        filialId: veiculos.filialId,
        departamentoId: veiculos.departamentoId,
      })
      .from(veiculos)
      .innerJoin(filiais, eq(filiais.id, veiculos.filialId))
      .where(
        and(
          doRecorte(r),
          ne(veiculos.situacao, 'inativo'),
          r.departamentoIds ? inArray(veiculos.departamentoId, r.departamentoIds) : undefined,
        ),
      );
  }

  async entregasChecklist(veiculoIds: string[], desde: Date, ate: Date) {
    if (!veiculoIds.length) return [];
    return this.db
      .select({ veiculoId: checklists.veiculoId, em: checklists.criadoEm })
      .from(checklists)
      .where(
        and(
          inArray(checklists.veiculoId, veiculoIds),
          ne(checklists.revisao, 'recusado'),
          gte(checklists.criadoEm, desde),
          lt(checklists.criadoEm, ate),
        ),
      );
  }
}
