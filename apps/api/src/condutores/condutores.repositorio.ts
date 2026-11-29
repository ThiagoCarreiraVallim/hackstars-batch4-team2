import { condutores, filiais, veiculos, type Db } from '@frota/db';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, gt, gte, ilike, inArray, lt, lte, type SQL } from 'drizzle-orm';
import { condicaoEscopo, type FiltroRestrito } from '../comum/escopo-sql';
import { DB } from '../core/tokens';
import type { CondutorLinha, FiltrosCondutores } from './condutores.schema';

export abstract class CondutoresRepositorio {
  /** `hoje` = dia atual em MT (00:00 UTC), base do filtro de CNH. */
  abstract listar(
    filtros: FiltrosCondutores,
    hoje: Date,
    restricao?: FiltroRestrito,
  ): Promise<CondutorLinha[]>;
  abstract porId(id: string, restricao?: FiltroRestrito): Promise<CondutorLinha | null>;
}

const DIA_MS = 86_400_000;

export function filtroCnh(f: Pick<FiltrosCondutores, 'cnh' | 'diasAlerta'>, hoje: Date) {
  const limite = new Date(hoje.getTime() + f.diasAlerta * DIA_MS);
  switch (f.cnh) {
    case 'vencida':
      return lt(condutores.cnhValidade, hoje);
    case 'vencendo':
      return and(gte(condutores.cnhValidade, hoje), lte(condutores.cnhValidade, limite));
    case 'alerta':
      return lte(condutores.cnhValidade, limite);
    case 'em_dia':
      return gt(condutores.cnhValidade, limite);
    default:
      return undefined;
  }
}

@Injectable()
export class CondutoresRepositorioDrizzle extends CondutoresRepositorio {
  constructor(@Inject(DB) private readonly db: Db) {
    super();
  }

  private async consulta(onde: SQL | undefined, limite = 1000, offset = 0) {
    const linhas = await this.db
      .select({ c: condutores, filial: filiais.cidade })
      .from(condutores)
      .leftJoin(filiais, eq(filiais.id, condutores.filialId))
      .where(onde)
      .orderBy(asc(condutores.nome))
      .limit(limite)
      .offset(offset);
    const ids = linhas.map((l) => l.c.id);
    const fixos = ids.length
      ? await this.db
          .select({ id: veiculos.id, placa: veiculos.placa, condutorId: veiculos.condutorId })
          .from(veiculos)
          .where(inArray(veiculos.condutorId, ids))
          .orderBy(asc(veiculos.placa))
      : [];
    return linhas.map(({ c, filial }): CondutorLinha => ({
      id: c.id,
      nome: c.nome,
      cpf: c.cpf,
      cnh: c.cnh,
      cnhValidade: c.cnhValidade,
      filialId: c.filialId,
      filial,
      telefone: c.telefone,
      email: c.email,
      papel: c.papel,
      ativo: c.ativo,
      cadastroBloqueado: c.cadastroBloqueado,
      motivoBloqueio: c.motivoBloqueio,
      exigirDocumentacao: c.exigirDocumentacao,
      veiculos: fixos.filter((v) => v.condutorId === c.id).map(({ id, placa }) => ({ id, placa })),
      simulado: c.simulado,
    }));
  }

  /** Escopo C4: filial e setor da pessoa (sem setor continua visível ao gestor da filial). */
  private escopo(restricao?: FiltroRestrito) {
    return condicaoEscopo(restricao, {
      filialId: condutores.filialId,
      departamentoId: condutores.departamentoId,
    });
  }

  listar(f: FiltrosCondutores, hoje: Date, restricao?: FiltroRestrito) {
    return this.consulta(
      and(
        this.escopo(restricao),
        f.filialId ? eq(condutores.filialId, f.filialId) : undefined,
        f.departamentoId ? eq(condutores.departamentoId, f.departamentoId) : undefined,
        f.papel ? eq(condutores.papel, f.papel) : undefined,
        f.ativo !== undefined ? eq(condutores.ativo, f.ativo) : undefined,
        f.busca ? ilike(condutores.nome, `%${f.busca}%`) : undefined,
        filtroCnh(f, hoje),
      ),
      f.limite,
      f.offset,
    );
  }

  async porId(id: string, restricao?: FiltroRestrito) {
    const [linha] = await this.consulta(and(eq(condutores.id, id), this.escopo(restricao)), 1);
    return linha ?? null;
  }
}
