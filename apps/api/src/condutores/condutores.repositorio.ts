import { condutores, filiais, veiculos, type Db } from '@frota/db';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, gt, gte, ilike, inArray, lt, lte, type SQL } from 'drizzle-orm';
import type { Restricao } from '@frota/auth';
import { SEM_RESTRICAO, condicaoDeArea } from '../comum/escopo-sql';
import { DB } from '../core/tokens';
import type { CondutorLinha, FiltrosCondutores } from './condutores.schema';

export abstract class CondutoresRepositorio {
  /** `hoje` = dia atual em MT (00:00 UTC), base do filtro de CNH. */
  /** `area` = restrição C4 já resolvida (filial e setor da pessoa). */
  abstract listar(
    filtros: FiltrosCondutores,
    hoje: Date,
    area?: Restricao,
  ): Promise<CondutorLinha[]>;
  abstract porId(id: string): Promise<CondutorLinha | null>;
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
      departamentoId: c.departamentoId,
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

  listar(f: FiltrosCondutores, hoje: Date, area: Restricao = SEM_RESTRICAO) {
    return this.consulta(
      and(
        condicaoDeArea(area, {
          filialId: condutores.filialId,
          departamentoId: condutores.departamentoId,
        }),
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

  async porId(id: string) {
    const [linha] = await this.consulta(eq(condutores.id, id), 1);
    return linha ?? null;
  }
}
