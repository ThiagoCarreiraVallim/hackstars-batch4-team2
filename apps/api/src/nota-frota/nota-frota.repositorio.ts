import { chamados, condutores, filiais, telefonesPessoa, veiculos, type Db } from '@frota/db';
import { Inject, Injectable } from '@nestjs/common';
import { and, count, eq, gte, inArray, lt, ne } from 'drizzle-orm';
import { DB } from '../core/tokens';
import type { Recorte } from '../metas/recorte';
import type { ChamadoNota, PessoaNota } from './nota-frota.schema';

export abstract class NotaFrotaRepositorio {
  /** Chamados (não cancelados) de veículos do recorte, abertos no período. */
  abstract chamados(recorte: Recorte): Promise<ChamadoNota[]>;
  /** Pessoas ativas cadastradas nas filiais do recorte, com o nº de telefones. */
  abstract pessoas(recorte: Recorte): Promise<PessoaNota[]>;
}

const daFilial = (r: Recorte) =>
  and(
    r.empresaIds ? inArray(filiais.empresaId, r.empresaIds) : undefined,
    r.filialIds ? inArray(filiais.id, r.filialIds) : undefined,
    r.cidade ? eq(filiais.cidade, r.cidade) : undefined,
  );

@Injectable()
export class NotaFrotaRepositorioDrizzle extends NotaFrotaRepositorio {
  constructor(@Inject(DB) private readonly db: Db) {
    super();
  }

  chamados(r: Recorte) {
    return this.db
      .select({
        id: chamados.id,
        filialId: veiculos.filialId,
        status: chamados.status,
        slaHoras: chamados.slaHoras,
        responsavel: chamados.responsavel,
        abertoEm: chamados.abertoEm,
        resolvidoEm: chamados.resolvidoEm,
      })
      .from(chamados)
      .innerJoin(veiculos, eq(veiculos.id, chamados.veiculoId))
      .innerJoin(filiais, eq(filiais.id, veiculos.filialId))
      .where(
        and(
          daFilial(r),
          r.departamentoIds ? inArray(veiculos.departamentoId, r.departamentoIds) : undefined,
          ne(chamados.status, 'cancelado'),
          gte(chamados.abertoEm, r.inicio),
          lt(chamados.abertoEm, r.fim),
        ),
      );
  }

  pessoas(r: Recorte) {
    return this.db
      .select({
        id: condutores.id,
        filialId: condutores.filialId,
        papel: condutores.papel,
        cnhValidade: condutores.cnhValidade,
        telefones: count(telefonesPessoa.id),
      })
      .from(condutores)
      .innerJoin(filiais, eq(filiais.id, condutores.filialId))
      .leftJoin(telefonesPessoa, eq(telefonesPessoa.condutorId, condutores.id))
      .where(and(daFilial(r), eq(condutores.ativo, true)))
      .groupBy(condutores.id, condutores.filialId, condutores.papel, condutores.cnhValidade);
  }
}
