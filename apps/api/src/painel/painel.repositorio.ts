import {
  chamados,
  checklists,
  condutores,
  empresas,
  filiais,
  liberacoesAbastecimento,
  multas,
  orcamentos,
  subunidades,
  veiculos,
  type Db,
} from '@frota/db';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, gt, gte, inArray, isNull, lt, max, ne, or } from 'drizzle-orm';
import { condicaoEscopo, semSetor } from '../comum/escopo-sql';
import { DB } from '../core/tokens';
import type {
  ChamadoPainel,
  CondutorPainel,
  EmpresaPainel,
  Escopo,
  FilialPainel,
  LiberacaoPainel,
  MultaPainel,
  OrcamentoPainel,
  VeiculoPainel,
} from './painel.schema';

export abstract class PainelRepositorio {
  abstract empresas(): Promise<EmpresaPainel[]>;
  abstract filiais(escopo: Escopo): Promise<FilialPainel[]>;
  /** Veículos não inativos do escopo, com a data do último checklist não recusado. */
  abstract veiculos(escopo: Escopo): Promise<VeiculoPainel[]>;
  /** Chamados ainda abertos ou abertos no período. */
  abstract chamados(escopo: Escopo): Promise<ChamadoPainel[]>;
  abstract condutores(escopo: Escopo): Promise<CondutorPainel[]>;
  abstract liberacoesAtivas(escopo: Escopo, agora: Date): Promise<LiberacaoPainel[]>;
  /** Multas recebidas (sem condutor indicado) com prazo de indicação ou recurso. */
  abstract multasComPrazo(escopo: Escopo): Promise<MultaPainel[]>;
  /** Linhas do orçamento do ano do período, até o fim do período. */
  abstract orcamento(escopo: Escopo): Promise<OrcamentoPainel[]>;
}

const doVeiculo = (e: Escopo) =>
  and(
    condicaoEscopo(e.restricao, {
      empresaId: veiculos.empresaId,
      filialId: veiculos.filialId,
      departamentoId: veiculos.departamentoId,
    }),
    e.empresaId ? eq(veiculos.empresaId, e.empresaId) : undefined,
    e.filialId ? eq(veiculos.filialId, e.filialId) : undefined,
    e.departamentoId ? eq(veiculos.departamentoId, e.departamentoId) : undefined,
    e.veiculoId ? eq(veiculos.id, e.veiculoId) : undefined,
  );

@Injectable()
export class PainelRepositorioDrizzle extends PainelRepositorio {
  constructor(@Inject(DB) private readonly db: Db) {
    super();
  }

  empresas() {
    return this.db.select({ id: empresas.id, nome: empresas.nome }).from(empresas);
  }

  filiais(e: Escopo) {
    return this.db
      .select({
        id: filiais.id,
        nome: filiais.nome,
        cidade: filiais.cidade,
        empresaId: filiais.empresaId,
      })
      .from(filiais)
      .where(
        and(
          condicaoEscopo(semSetor(e.restricao), {
            empresaId: filiais.empresaId,
            filialId: filiais.id,
          }),
          e.empresaId ? eq(filiais.empresaId, e.empresaId) : undefined,
          e.filialId ? eq(filiais.id, e.filialId) : undefined,
        ),
      );
  }

  async veiculos(e: Escopo) {
    const ultimos = this.db
      .select({ veiculoId: checklists.veiculoId, em: max(checklists.realizadoEm).as('em') })
      .from(checklists)
      .where(ne(checklists.revisao, 'recusado'))
      .groupBy(checklists.veiculoId)
      .as('ultimos');
    const linhas = await this.db
      .select({
        id: veiculos.id,
        placa: veiculos.placa,
        empresaId: veiculos.empresaId,
        filialId: veiculos.filialId,
        departamentoId: veiculos.departamentoId,
        condutorId: veiculos.condutorId,
        uso: veiculos.uso,
        situacao: veiculos.situacao,
        combustivel: veiculos.combustivel,
        cartaoFinal: veiculos.cartaoFinal,
        cartaoStatus: veiculos.cartaoStatus,
        cartaoMotivo: veiculos.cartaoMotivo,
        cartaoAtualizadoEm: veiculos.cartaoAtualizadoEm,
        ultimoChecklistEm: ultimos.em,
      })
      .from(veiculos)
      .leftJoin(ultimos, eq(ultimos.veiculoId, veiculos.id))
      .where(and(doVeiculo(e), ne(veiculos.situacao, 'inativo')));
    // max() numa subconsulta volta como texto do driver: converte para Date
    return linhas.map((v) => ({
      ...v,
      ultimoChecklistEm: v.ultimoChecklistEm ? new Date(v.ultimoChecklistEm) : null,
    }));
  }

  chamados(e: Escopo) {
    return this.db
      .select({
        id: chamados.id,
        veiculoId: chamados.veiculoId,
        placa: veiculos.placa,
        filialId: veiculos.filialId,
        categoria: chamados.categoria,
        prioridade: chamados.prioridade,
        status: chamados.status,
        slaHoras: chamados.slaHoras,
        abertoEm: chamados.abertoEm,
        resolvidoEm: chamados.resolvidoEm,
      })
      .from(chamados)
      .leftJoin(veiculos, eq(veiculos.id, chamados.veiculoId))
      .where(
        and(
          doVeiculo(e),
          lt(chamados.abertoEm, e.fim),
          or(
            gte(chamados.abertoEm, e.inicio),
            inArray(chamados.status, ['aberto', 'em_andamento', 'aguardando']),
          ),
        ),
      );
  }

  condutores(e: Escopo) {
    return this.db
      .select({
        id: condutores.id,
        filialId: condutores.filialId,
        nome: condutores.nome,
        telefone: condutores.telefone,
        cnhValidade: condutores.cnhValidade,
      })
      .from(condutores)
      .where(
        and(
          eq(condutores.ativo, true),
          condicaoEscopo(e.restricao, {
            empresaId: condutores.empresaId,
            filialId: condutores.filialId,
            departamentoId: condutores.departamentoId,
          }),
          e.filialId ? eq(condutores.filialId, e.filialId) : undefined,
          e.veiculoId
            ? inArray(
                condutores.id,
                this.db
                  .select({ id: veiculos.condutorId })
                  .from(veiculos)
                  .where(eq(veiculos.id, e.veiculoId)),
              )
            : undefined,
        ),
      );
  }

  async liberacoesAtivas(e: Escopo, agora: Date) {
    const linhas = await this.db
      .select({
        veiculoId: liberacoesAbastecimento.veiculoId,
        placa: veiculos.placa,
        litrosMax: liberacoesAbastecimento.litrosMax,
        validaAte: liberacoesAbastecimento.validaAte,
      })
      .from(liberacoesAbastecimento)
      .innerJoin(veiculos, eq(veiculos.id, liberacoesAbastecimento.veiculoId))
      .where(
        and(
          doVeiculo(e),
          eq(liberacoesAbastecimento.revisao, 'aprovado'),
          gt(liberacoesAbastecimento.validaAte, agora),
        ),
      );
    return linhas;
  }

  async multasComPrazo(e: Escopo) {
    const linhas = await this.db
      .select({
        id: multas.id,
        veiculoId: multas.veiculoId,
        placa: veiculos.placa,
        ait: multas.ait,
        valor: multas.valor,
        prazoIndicacao: multas.prazoIndicacao,
        prazoRecurso: multas.prazoRecurso,
      })
      .from(multas)
      .innerJoin(veiculos, eq(veiculos.id, multas.veiculoId))
      .where(and(doVeiculo(e), eq(multas.status, 'recebida'), isNull(multas.condutorId)));
    return linhas.map((m) => ({ ...m, valor: Number(m.valor) }));
  }

  orcamento(e: Escopo) {
    const inicioAno = new Date(Date.UTC(e.inicio.getUTCFullYear(), 0, 1));
    return this.db
      .select({
        filialId: orcamentos.filialId,
        area: subunidades.nome,
        categoria: orcamentos.categoria,
        origem: orcamentos.origem,
        competencia: orcamentos.competencia,
        previsto: orcamentos.previsto,
        realizado: orcamentos.realizado,
      })
      .from(orcamentos)
      .innerJoin(subunidades, eq(subunidades.id, orcamentos.centroCustoId))
      .innerJoin(filiais, eq(filiais.id, orcamentos.filialId))
      .where(
        and(
          // o orçamento é por filial e área (centro de custo): não tem setor
          condicaoEscopo(semSetor(e.restricao), {
            empresaId: filiais.empresaId,
            filialId: orcamentos.filialId,
          }),
          e.empresaId ? eq(filiais.empresaId, e.empresaId) : undefined,
          e.filialId ? eq(orcamentos.filialId, e.filialId) : undefined,
          gte(orcamentos.competencia, inicioAno),
          lt(orcamentos.competencia, e.fim),
        ),
      );
  }
}
