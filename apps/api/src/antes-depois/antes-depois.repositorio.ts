import type { Restricao } from '@frota/auth';
import { chamados, checklists, veiculos, type Db } from '@frota/db';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, gte, inArray, lte, or } from 'drizzle-orm';
import { SITUACOES_ENTREGUE } from '../checklists/checklists.repositorio';
import { condicaoDeArea } from '../comum/escopo-sql';
import { DB } from '../core/tokens';
import type { ChamadoIndicador, ChecklistIndicador, VeiculoIndicador } from './indicadores';

export abstract class AntesDepoisRepositorio {
  /** Veículos `ativo`/`bloqueado` da área (os mesmos do checklist semanal). */
  abstract veiculos(area: Restricao): Promise<VeiculoIndicador[]>;
  /** Entregas desde `desde` e os em aprovação dos veículos. */
  abstract checklists(veiculoIds: string[], desde: Date): Promise<ChecklistIndicador[]>;
  /** Chamados abertos em [de, ate] na área (pelo veículo). */
  abstract chamados(area: Restricao, de: Date, ate: Date): Promise<ChamadoIndicador[]>;
}

const areaDoVeiculo = (area: Restricao) =>
  condicaoDeArea(area, {
    empresaId: veiculos.empresaId,
    filialId: veiculos.filialId,
    departamentoId: veiculos.departamentoId,
  });

@Injectable()
export class AntesDepoisRepositorioDrizzle extends AntesDepoisRepositorio {
  constructor(@Inject(DB) private readonly db: Db) {
    super();
  }

  veiculos(area: Restricao) {
    return this.db
      .select({ id: veiculos.id, simulado: veiculos.simulado })
      .from(veiculos)
      .where(and(inArray(veiculos.situacao, ['ativo', 'bloqueado']), areaDoVeiculo(area)));
  }

  async checklists(veiculoIds: string[], desde: Date) {
    if (!veiculoIds.length) return [];
    return this.db
      .select({
        veiculoId: checklists.veiculoId,
        criadoEm: checklists.criadoEm,
        prazoSituacao: checklists.prazoSituacao,
        aprovacaoAte: checklists.aprovacaoAte,
        simulado: checklists.simulado,
      })
      .from(checklists)
      .where(
        and(
          inArray(checklists.veiculoId, veiculoIds),
          or(
            and(
              gte(checklists.criadoEm, desde),
              inArray(checklists.prazoSituacao, [...SITUACOES_ENTREGUE]),
            ),
            eq(checklists.prazoSituacao, 'em_aprovacao'),
          ),
        ),
      );
  }

  chamados(area: Restricao, de: Date, ate: Date) {
    return this.db
      .select({
        status: chamados.status,
        responsavel: chamados.responsavel,
        abertoEm: chamados.abertoEm,
        prazoEm: chamados.prazoEm,
        slaHoras: chamados.slaHoras,
        resolvidoEm: chamados.resolvidoEm,
        simulado: chamados.simulado,
      })
      .from(chamados)
      .leftJoin(veiculos, eq(veiculos.id, chamados.veiculoId))
      .where(and(gte(chamados.abertoEm, de), lte(chamados.abertoEm, ate), areaDoVeiculo(area)));
  }
}
