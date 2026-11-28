import { abastecimentos, multas, revisoesProgramadas, type Db } from '@frota/db';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, gte, lt, sql } from 'drizzle-orm';
import { diaIso, fimDoDia, inicioDoDia } from '../comum/datas';
import { DB } from '../core/tokens';
import type {
  AbastecimentoResposta,
  FiltrosAbastecimentosVeiculo,
  FiltrosMultas,
  FiltrosRevisoesVeiculo,
  MultaResposta,
  RevisaoResposta,
} from './consultas-agente.schema';

export abstract class ConsultasAgenteRepositorio {
  abstract abastecimentos(
    veiculoId: string,
    filtros: FiltrosAbastecimentosVeiculo,
  ): Promise<AbastecimentoResposta[]>;
  abstract revisoes(veiculoId: string, filtros: FiltrosRevisoesVeiculo): Promise<RevisaoResposta[]>;
  abstract multas(filtros: FiltrosMultas): Promise<MultaResposta[]>;
}

@Injectable()
export class ConsultasAgenteRepositorioDrizzle extends ConsultasAgenteRepositorio {
  constructor(@Inject(DB) private readonly db: Db) {
    super();
  }

  async abastecimentos(veiculoId: string, f: FiltrosAbastecimentosVeiculo) {
    const linhas = await this.db
      .select()
      .from(abastecimentos)
      .where(
        and(
          eq(abastecimentos.veiculoId, veiculoId),
          f.desde ? gte(abastecimentos.ocorridoEm, inicioDoDia(f.desde)) : undefined,
          f.ate ? lt(abastecimentos.ocorridoEm, fimDoDia(f.ate)) : undefined,
          f.status ? eq(abastecimentos.status, f.status) : undefined,
        ),
      )
      .orderBy(asc(abastecimentos.ocorridoEm))
      .limit(f.limite);
    return linhas.map((a) => ({
      id: a.id,
      veiculoId: a.veiculoId,
      condutorId: a.condutorId,
      data: a.ocorridoEm,
      posto: a.posto,
      cidade: a.cidade,
      litros: a.litros,
      valor: a.valor,
      km: a.km,
      combustivel: a.combustivel,
      status: a.status,
      motivoRecusa: a.motivoRecusa,
      codigoBloqueio: a.codigoBloqueio,
      mensagemPrime: a.mensagemPrime,
      cartaoFinal: a.cartaoFinal,
      origem: a.origem,
    }));
  }

  async revisoes(veiculoId: string, f: FiltrosRevisoesVeiculo) {
    const linhas = await this.db
      .select()
      .from(revisoesProgramadas)
      .where(
        and(
          eq(revisoesProgramadas.veiculoId, veiculoId),
          f.pendentes ? eq(revisoesProgramadas.realizada, false) : undefined,
        ),
      )
      .orderBy(
        sql`${revisoesProgramadas.dataPrevista} asc nulls last`,
        asc(revisoesProgramadas.kmPrevisto),
      );
    return linhas.map((r) => ({
      id: r.id,
      veiculoId: r.veiculoId,
      descricao: r.descricao,
      kmPrevisto: r.kmPrevisto,
      dataPrevista: diaIso(r.dataPrevista),
      realizada: r.realizada,
    }));
  }

  async multas(f: FiltrosMultas) {
    const linhas = await this.db
      .select()
      .from(multas)
      .where(
        and(
          f.veiculoId ? eq(multas.veiculoId, f.veiculoId) : undefined,
          f.condutorId ? eq(multas.condutorId, f.condutorId) : undefined,
          f.status ? eq(multas.status, f.status) : undefined,
        ),
      )
      .orderBy(desc(multas.dataInfracao))
      .limit(f.limite)
      .offset(f.offset);
    return linhas.map((m) => ({
      id: m.id,
      veiculoId: m.veiculoId,
      condutorId: m.condutorId,
      dataInfracao: m.dataInfracao,
      codigoInfracao: m.codigoInfracao,
      ait: m.ait,
      local: m.local,
      descricao: m.descricao,
      // numeric sem mode: o driver devolve string
      valor: Number(m.valor),
      prazoRecurso: diaIso(m.prazoRecurso),
      prazoIndicacao: diaIso(m.prazoIndicacao),
      status: m.status,
    }));
  }
}
