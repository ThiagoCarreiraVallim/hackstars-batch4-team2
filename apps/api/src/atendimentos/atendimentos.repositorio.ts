import {
  atendimentos,
  chamados,
  checklists,
  comprovantesAbastecimento,
  condutores,
  ordensServico,
  registrosKm,
  utilizacoes,
  veiculos,
  type Db,
} from '@frota/db';
import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, gte, like, lt, max, type SQL } from 'drizzle-orm';
import { DB } from '../core/tokens';
import type {
  AtendimentoResposta,
  AtualizarAtendimento,
  CriarAtendimento,
  FiltrosAtendimentos,
  Vinculados,
} from './atendimentos.schema';

export type NovoAtendimento = CriarAtendimento & { codigo: string };
export type MudancaAtendimento = AtualizarAtendimento & { encerradoEm?: Date | null };

export abstract class AtendimentosRepositorio {
  abstract listar(filtros: FiltrosAtendimentos): Promise<AtendimentoResposta[]>;
  abstract porId(id: string): Promise<AtendimentoResposta | null>;
  abstract porIdMensagem(idMensagem: string): Promise<AtendimentoResposta | null>;
  /** Maior código OS-AAAAMMDD-NNNN já usado no dia (atendimentos e ordens de serviço). */
  abstract ultimoCodigoDoDia(dia: string): Promise<string | null>;
  abstract criar(dados: NovoAtendimento, agora: Date): Promise<AtendimentoResposta>;
  abstract atualizar(
    id: string,
    mudanca: MudancaAtendimento,
    agora: Date,
  ): Promise<AtendimentoResposta | null>;
  abstract vinculados(id: string): Promise<Vinculados>;
}

type Linha = {
  a: typeof atendimentos.$inferSelect;
  pessoaNome: string | null;
  veiculoPlaca: string | null;
};

function paraResposta({ a, pessoaNome, veiculoPlaca }: Linha): AtendimentoResposta {
  return {
    id: a.id,
    codigo: a.codigo,
    pessoaId: a.pessoaId,
    pessoaNome,
    veiculoId: a.veiculoId,
    veiculoPlaca,
    canal: a.canal,
    situacao: a.situacao,
    assunto: a.assunto,
    categoria: a.categoria,
    prioridade: a.prioridade,
    resumo: a.resumo,
    responsavel: a.responsavel,
    idMensagem: a.idMensagem,
    abertoEm: a.abertoEm,
    atualizadoEm: a.atualizadoEm,
    encerradoEm: a.encerradoEm,
    simulado: a.simulado,
  };
}

@Injectable()
export class AtendimentosRepositorioDrizzle extends AtendimentosRepositorio {
  constructor(@Inject(DB) private readonly db: Db) {
    super();
  }

  private consulta(onde?: SQL) {
    return this.db
      .select({ a: atendimentos, pessoaNome: condutores.nome, veiculoPlaca: veiculos.placa })
      .from(atendimentos)
      .leftJoin(condutores, eq(condutores.id, atendimentos.pessoaId))
      .leftJoin(veiculos, eq(veiculos.id, atendimentos.veiculoId))
      .where(onde);
  }

  async listar(f: FiltrosAtendimentos) {
    const linhas = await this.consulta(
      and(
        f.situacao ? eq(atendimentos.situacao, f.situacao) : undefined,
        f.pessoaId ? eq(atendimentos.pessoaId, f.pessoaId) : undefined,
        f.veiculoId ? eq(atendimentos.veiculoId, f.veiculoId) : undefined,
        f.canal ? eq(atendimentos.canal, f.canal) : undefined,
        f.desde ? gte(atendimentos.abertoEm, f.desde) : undefined,
        f.ate ? lt(atendimentos.abertoEm, f.ate) : undefined,
      ),
    )
      .orderBy(desc(atendimentos.abertoEm))
      .limit(f.limite)
      .offset(f.offset);
    return linhas.map(paraResposta);
  }

  async porId(id: string) {
    const [linha] = await this.consulta(eq(atendimentos.id, id));
    return linha ? paraResposta(linha) : null;
  }

  async porIdMensagem(idMensagem: string) {
    const [linha] = await this.consulta(eq(atendimentos.idMensagem, idMensagem));
    return linha ? paraResposta(linha) : null;
  }

  async ultimoCodigoDoDia(dia: string) {
    const padrao = `OS-${dia}-%`;
    const [[a], [o], [c]] = await Promise.all([
      this.db
        .select({ codigo: max(atendimentos.codigo) })
        .from(atendimentos)
        .where(like(atendimentos.codigo, padrao)),
      this.db
        .select({ codigo: max(ordensServico.codigo) })
        .from(ordensServico)
        .where(like(ordensServico.codigo, padrao)),
      // o protocolo do chamado (C5) usa a mesma sequência do dia
      this.db
        .select({ codigo: max(chamados.protocolo) })
        .from(chamados)
        .where(like(chamados.protocolo, padrao)),
    ]);
    const codigos = [a?.codigo, o?.codigo, c?.codigo].filter((x): x is string => Boolean(x)).sort();
    return codigos.at(-1) ?? null;
  }

  async criar(dados: NovoAtendimento, agora: Date) {
    const [novo] = await this.db
      .insert(atendimentos)
      .values({
        codigo: dados.codigo,
        pessoaId: dados.pessoaId,
        veiculoId: dados.veiculoId ?? null,
        canal: dados.canal,
        assunto: dados.assunto ?? null,
        categoria: dados.categoria ?? null,
        prioridade: dados.prioridade,
        idMensagem: dados.idMensagem,
        abertoEm: agora,
        criadoEm: agora,
        atualizadoEm: agora,
      })
      .returning({ id: atendimentos.id });
    return (await this.porId(novo!.id))!;
  }

  async atualizar(id: string, mudanca: MudancaAtendimento, agora: Date) {
    const [alterado] = await this.db
      .update(atendimentos)
      .set({ ...mudanca, atualizadoEm: agora })
      .where(eq(atendimentos.id, id))
      .returning({ id: atendimentos.id });
    return alterado ? this.porId(id) : null;
  }

  async vinculados(id: string): Promise<Vinculados> {
    const [chs, cks, uts, kms, cps] = await Promise.all([
      this.db
        .select({ id: chamados.id, em: chamados.abertoEm, descricao: chamados.categoria })
        .from(chamados)
        .where(eq(chamados.atendimentoId, id)),
      this.db
        .select({ id: checklists.id, em: checklists.realizadoEm, revisao: checklists.revisao })
        .from(checklists)
        .where(eq(checklists.atendimentoId, id)),
      this.db
        .select({ id: utilizacoes.id, em: utilizacoes.registradoEm, descricao: utilizacoes.tipo })
        .from(utilizacoes)
        .where(eq(utilizacoes.atendimentoId, id)),
      this.db
        .select({ id: registrosKm.id, em: registrosKm.registradoEm, km: registrosKm.km })
        .from(registrosKm)
        .where(eq(registrosKm.atendimentoId, id)),
      this.db
        .select({ id: comprovantesAbastecimento.id, em: comprovantesAbastecimento.registradoEm })
        .from(comprovantesAbastecimento)
        .where(eq(comprovantesAbastecimento.atendimentoId, id)),
    ]);
    return {
      chamados: chs,
      checklists: cks.map((c) => ({ id: c.id, em: c.em, descricao: `revisão ${c.revisao}` })),
      utilizacoes: uts,
      registrosKm: kms.map((k) => ({ id: k.id, em: k.em, descricao: `${k.km} km` })),
      comprovantes: cps.map((c) => ({ ...c, descricao: 'comprovante de abastecimento' })),
    };
  }
}
