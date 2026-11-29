import type { Restricao } from '@frota/auth';
import { condutores, possesVeiculo, utilizacoes, veiculos, type Db } from '@frota/db';
import { decidirPosse, type DecisaoPosse } from '@frota/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, gte, isNull, notExists, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { SEM_RESTRICAO, condicaoDeArea } from '../comum/escopo-sql';
import { DB } from '../core/tokens';
import { gravarKm } from '../km-registros/km';
import type {
  CriarUtilizacao,
  FiltrosPosses,
  FiltrosUtilizacoes,
  Passagem,
  PosseListada,
  PosseResposta,
  UtilizacaoResposta,
} from './utilizacoes.schema';

export interface ResultadoUtilizacao {
  utilizacao: UtilizacaoResposta;
  /** Posse do veículo depois do registro (null = nenhuma aberta). */
  posse: PosseResposta | null;
  decisao: DecisaoPosse;
}

export interface ResultadoPassagem {
  encerrada: PosseResposta | null;
  aberta: PosseResposta;
  decisao: DecisaoPosse;
}

/** Filial e setor do veículo (C4). */
export interface VeiculoArea {
  id: string;
  filialId: string;
  departamentoId: string | null;
}

/** O que decide se a pessoa pode receber o veículo numa passagem. */
export interface CondutorPassagem {
  id: string;
  filialId: string;
  departamentoId: string | null;
  ativo: boolean;
  cadastroBloqueado: boolean;
  cnhValidade: Date | null;
}

export abstract class UtilizacoesRepositorio {
  abstract porIdMensagem(idMensagem: string): Promise<UtilizacaoResposta | null>;
  abstract posseAberta(veiculoId: string): Promise<PosseResposta | null>;
  /** Grava a utilização, ajusta a posse (decidirPosse) e registra o km, numa transação. */
  abstract registrar(dados: CriarUtilizacao, agora: Date): Promise<ResultadoUtilizacao>;
  abstract listar(filtros: FiltrosUtilizacoes): Promise<UtilizacaoResposta[]>;
  abstract passar(dados: Passagem, agora: Date): Promise<ResultadoPassagem>;
  /** `area` = restrição C4 já resolvida (filial e setor do veículo). */
  abstract posses(filtros: FiltrosPosses, area?: Restricao): Promise<PosseListada[]>;
  abstract veiculoArea(veiculoId: string): Promise<VeiculoArea | null>;
  abstract condutorPassagem(condutorId: string): Promise<CondutorPassagem | null>;
}

export function paraUtilizacao(u: typeof utilizacoes.$inferSelect): UtilizacaoResposta {
  return {
    id: u.id,
    veiculoId: u.veiculoId,
    condutorId: u.condutorId,
    tipo: u.tipo,
    saidaId: u.saidaId,
    km: u.km,
    combustivel: u.combustivel,
    itinerario: u.itinerario,
    finalidade: u.finalidade,
    passageiros: u.passageiros,
    declaracaoDevolucao: u.declaracaoDevolucao,
    latitude: u.latitude,
    longitude: u.longitude,
    origem: u.origem,
    idMensagem: u.idMensagem,
    atendimentoId: u.atendimentoId,
    registradoEm: u.registradoEm,
  };
}

export function paraPosse(p: typeof possesVeiculo.$inferSelect): PosseResposta {
  return {
    id: p.id,
    veiculoId: p.veiculoId,
    condutorId: p.condutorId,
    inicio: p.inicio,
    fim: p.fim,
    kmInicio: p.kmInicio,
    kmFim: p.kmFim,
  };
}

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

@Injectable()
export class UtilizacoesRepositorioDrizzle extends UtilizacoesRepositorio {
  constructor(@Inject(DB) private readonly db: Db) {
    super();
  }

  async porIdMensagem(idMensagem: string) {
    const [linha] = await this.db
      .select()
      .from(utilizacoes)
      .where(eq(utilizacoes.idMensagem, idMensagem));
    return linha ? paraUtilizacao(linha) : null;
  }

  async posseAberta(veiculoId: string) {
    const linha = await this.abertaDo(this.db, veiculoId);
    return linha ? paraPosse(linha) : null;
  }

  private async abertaDo(tx: Tx | Db, veiculoId: string) {
    const [linha] = await tx
      .select()
      .from(possesVeiculo)
      .where(and(eq(possesVeiculo.veiculoId, veiculoId), isNull(possesVeiculo.fim)))
      .orderBy(desc(possesVeiculo.inicio))
      .limit(1);
    return linha ?? null;
  }

  /** Trava o veículo: duas mudanças de posse do mesmo carro não se cruzam. */
  private async travar(tx: Tx, veiculoId: string) {
    await tx
      .select({ id: veiculos.id })
      .from(veiculos)
      .where(eq(veiculos.id, veiculoId))
      .for('update');
  }

  private async encerrar(tx: Tx, posseId: string, km: number | null, agora: Date) {
    const [linha] = await tx
      .update(possesVeiculo)
      .set({ fim: agora, kmFim: km, atualizadoEm: agora })
      .where(eq(possesVeiculo.id, posseId))
      .returning();
    return linha!;
  }

  private async abrir(
    tx: Tx,
    veiculoId: string,
    condutorId: string,
    km: number | null,
    agora: Date,
  ) {
    const [linha] = await tx
      .insert(possesVeiculo)
      .values({
        veiculoId,
        condutorId,
        inicio: agora,
        kmInicio: km,
        criadoEm: agora,
        atualizadoEm: agora,
      })
      .returning();
    return linha!;
  }

  async registrar(d: CriarUtilizacao, agora: Date): Promise<ResultadoUtilizacao> {
    return this.db.transaction(async (tx) => {
      await this.travar(tx, d.veiculoId);
      const aberta = await this.abertaDo(tx, d.veiculoId);
      const decisao = decidirPosse({ tipo: d.tipo, condutorId: d.condutorId, posseAberta: aberta });
      let posse: typeof aberta | null = aberta;
      if (decisao.acao === 'encerrar' && aberta) {
        await this.encerrar(tx, aberta.id, d.km, agora);
        posse = null;
      } else if (decisao.acao === 'abrir') {
        if (decisao.encerrarAtual && aberta) await this.encerrar(tx, aberta.id, d.km, agora);
        posse = await this.abrir(tx, d.veiculoId, d.condutorId, d.km, agora);
      }

      const saidaId = d.tipo === 'retorno' ? await this.saidaSemRetorno(tx, d) : null;
      const [utilizacao] = await tx
        .insert(utilizacoes)
        .values({
          veiculoId: d.veiculoId,
          condutorId: d.condutorId,
          tipo: d.tipo,
          saidaId,
          km: d.km,
          combustivel: d.combustivel,
          itinerario: d.itinerario ?? null,
          finalidade: d.finalidade ?? null,
          passageiros: d.passageiros ?? null,
          declaracaoDevolucao: d.declaracaoDevolucao,
          latitude: d.latitude ?? null,
          longitude: d.longitude ?? null,
          registradoEm: agora,
          origem: d.origem,
          idMensagem: d.idMensagem ?? null,
          atendimentoId: d.atendimentoId ?? null,
          criadoEm: agora,
        })
        .returning();
      // km do "peguei"/"devolvi" vira registro de km (Parte B do checklist)
      await gravarKm(
        tx,
        {
          veiculoId: d.veiculoId,
          condutorId: d.condutorId,
          km: d.km,
          fonte: 'checklist',
          origem: d.origem,
          atendimentoId: d.atendimentoId ?? null,
        },
        agora,
      );
      return {
        utilizacao: paraUtilizacao(utilizacao!),
        posse: posse ? paraPosse(posse) : null,
        decisao,
      };
    });
  }

  /** Última saída deste condutor com este veículo que ainda não teve retorno. */
  private async saidaSemRetorno(tx: Tx, d: CriarUtilizacao) {
    const retorno = alias(utilizacoes, 'retorno');
    const [saida] = await tx
      .select({ id: utilizacoes.id })
      .from(utilizacoes)
      .where(
        and(
          eq(utilizacoes.veiculoId, d.veiculoId),
          eq(utilizacoes.condutorId, d.condutorId),
          eq(utilizacoes.tipo, 'saida'),
          notExists(
            tx
              .select({ um: sql`1` })
              .from(retorno)
              .where(eq(retorno.saidaId, utilizacoes.id)),
          ),
        ),
      )
      .orderBy(desc(utilizacoes.registradoEm))
      .limit(1);
    return saida?.id ?? null;
  }

  async listar(f: FiltrosUtilizacoes) {
    const linhas = await this.db
      .select()
      .from(utilizacoes)
      .where(
        and(
          f.veiculoId ? eq(utilizacoes.veiculoId, f.veiculoId) : undefined,
          f.condutorId ? eq(utilizacoes.condutorId, f.condutorId) : undefined,
          f.tipo ? eq(utilizacoes.tipo, f.tipo) : undefined,
          f.desde ? gte(utilizacoes.registradoEm, f.desde) : undefined,
        ),
      )
      .orderBy(desc(utilizacoes.registradoEm))
      .limit(f.limite)
      .offset(f.offset);
    return linhas.map(paraUtilizacao);
  }

  async passar(d: Passagem, agora: Date): Promise<ResultadoPassagem> {
    return this.db.transaction(async (tx) => {
      await this.travar(tx, d.veiculoId);
      const aberta = await this.abertaDo(tx, d.veiculoId);
      const decisao = decidirPosse({
        tipo: 'passagem',
        condutorId: d.paraCondutorId,
        posseAberta: aberta,
      });
      const km = d.km ?? null;
      let encerrada = null;
      let nova = aberta;
      if (decisao.acao === 'abrir') {
        if (decisao.encerrarAtual && aberta)
          encerrada = await this.encerrar(tx, aberta.id, km, agora);
        nova = await this.abrir(tx, d.veiculoId, d.paraCondutorId, km, agora);
      }
      if (d.fixo) {
        await tx
          .update(veiculos)
          .set({ condutorId: d.paraCondutorId, atualizadoEm: agora })
          .where(eq(veiculos.id, d.veiculoId));
      }
      if (km !== null) {
        await gravarKm(
          tx,
          {
            veiculoId: d.veiculoId,
            condutorId: d.paraCondutorId,
            km,
            fonte: 'manual',
            origem: 'web',
          },
          agora,
        );
      }
      return {
        encerrada: encerrada ? paraPosse(encerrada) : null,
        aberta: paraPosse(nova!),
        decisao,
      };
    });
  }

  async posses(f: FiltrosPosses, area: Restricao = SEM_RESTRICAO) {
    const linhas = await this.db
      .select({ p: possesVeiculo, condutorNome: condutores.nome })
      .from(possesVeiculo)
      .innerJoin(veiculos, eq(veiculos.id, possesVeiculo.veiculoId))
      .innerJoin(condutores, eq(condutores.id, possesVeiculo.condutorId))
      .where(
        and(
          condicaoDeArea(area, {
            filialId: veiculos.filialId,
            departamentoId: veiculos.departamentoId,
          }),
          f.veiculoId ? eq(possesVeiculo.veiculoId, f.veiculoId) : undefined,
          f.condutorId ? eq(possesVeiculo.condutorId, f.condutorId) : undefined,
          f.abertas ? isNull(possesVeiculo.fim) : undefined,
        ),
      )
      .orderBy(desc(possesVeiculo.inicio))
      .limit(f.limite);
    return linhas.map(({ p, condutorNome }) => ({ ...paraPosse(p), condutorNome }));
  }

  async veiculoArea(veiculoId: string) {
    const [v] = await this.db
      .select({
        id: veiculos.id,
        filialId: veiculos.filialId,
        departamentoId: veiculos.departamentoId,
      })
      .from(veiculos)
      .where(eq(veiculos.id, veiculoId));
    return v ?? null;
  }

  async condutorPassagem(condutorId: string) {
    const [c] = await this.db
      .select({
        id: condutores.id,
        filialId: condutores.filialId,
        departamentoId: condutores.departamentoId,
        ativo: condutores.ativo,
        cadastroBloqueado: condutores.cadastroBloqueado,
        cnhValidade: condutores.cnhValidade,
      })
      .from(condutores)
      .where(eq(condutores.id, condutorId));
    return c ?? null;
  }
}
