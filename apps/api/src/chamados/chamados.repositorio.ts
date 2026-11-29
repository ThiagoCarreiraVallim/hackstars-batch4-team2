import type { Restricao } from '@frota/auth';
import {
  CHAMADO_STATUS,
  atrasado as estaAtrasado,
  diaCodigoOs,
  etapaDoChamado,
  protocoloDoChamado,
  type EtapaChamado,
  type EvidenciaTipo,
} from '@frota/domain';
import {
  atendimentos,
  categoriasChamado,
  chamadoEvidencias,
  chamadoHistorico,
  chamados,
  condutores,
  ordensServico,
  telefonesPessoa,
  veiculos,
  type Db,
} from '@frota/db';
import { Inject, Injectable } from '@nestjs/common';
import {
  and,
  asc,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  like,
  lt,
  max,
  not,
  or,
  sql,
  type AnyColumn,
  type SQL,
} from 'drizzle-orm';
import type { EvidenciaGravada } from '../armazenamento/evidencias.schema';
import { condicaoDeArea } from '../comum/escopo-sql';
import { DB } from '../core/tokens';
import type {
  CategoriaResposta,
  ChamadoResposta,
  EvidenciaResposta,
  FiltrosChamados,
  HistoricoResposta,
} from './chamados.schema';

type ChamadoStatus = (typeof CHAMADO_STATUS)[number];

export type EvidenciaNova = EvidenciaGravada & { tipo: EvidenciaTipo; nome: string };

export interface EventoHistorico {
  atorId: string | null;
  atorNome: string | null;
  deStatus: ChamadoStatus | null;
  paraStatus: ChamadoStatus | null;
  responsavel: string | null;
  texto: string;
}

export interface NovoChamado {
  id: string;
  veiculoId: string | null;
  abertoPor: string;
  canal: string;
  categoria: string;
  categoriaId: string | null;
  prioridade: ChamadoResposta['prioridade'];
  slaHoras: number;
  prazoEm: Date | null;
  descricao: string;
  idMensagem: string | null;
  atendimentoId: string | null;
  evidencias: EvidenciaNova[];
  enviadoPor: string;
  abertura: EventoHistorico;
}

export interface MudancaChamado {
  status?: ChamadoStatus;
  responsavel?: string;
  emTratamentoEm?: Date;
  resolvidoEm?: Date | null;
}

export interface ContatoAutor {
  pessoaId: string;
  telefone: string;
}

/**
 * O que a sessão vê na lista (C4). `area` = filial e setores já cruzados com o filtro pedido;
 * `autorId` = condutores.id da sessão, que sempre vê os chamados que abriu.
 */
export interface VisaoChamados {
  area: Restricao;
  autorId?: string | null;
}

export interface ArquivoEvidencia {
  chave: string;
  mimetype: string;
  nome: string;
}

export abstract class ChamadosRepositorio {
  abstract categorias(): Promise<CategoriaResposta[]>;
  abstract listar(
    filtros: FiltrosChamados,
    visao: VisaoChamados,
    agora: Date,
  ): Promise<ChamadoResposta[]>;
  abstract porId(id: string, agora: Date): Promise<ChamadoResposta | null>;
  abstract porIdMensagem(idMensagem: string, agora: Date): Promise<ChamadoResposta | null>;
  /** Grava chamado, evidências e o evento de abertura numa transação, com o protocolo do dia. */
  abstract criar(dados: NovoChamado, agora: Date): Promise<ChamadoResposta>;
  /** Atualiza e grava o evento no histórico (mesma transação). */
  abstract atualizar(
    id: string,
    mudanca: MudancaChamado,
    evento: EventoHistorico,
    agora: Date,
  ): Promise<{ chamado: ChamadoResposta; historicoId: string }>;
  abstract evidencia(chamadoId: string, evidenciaId: string): Promise<ArquivoEvidencia | null>;
  /** Pessoa cadastrada que abriu (`aberto_por` = condutores.id) e o telefone principal. */
  abstract contatoDoAutor(abertoPor: string): Promise<ContatoAutor | null>;
}

const HORA_MS = 60 * 60 * 1000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const ehUuid = (texto: string) => UUID.test(texto);

/** Status do banco de cada etapa do C5. */
export const STATUS_DA_ETAPA = Object.fromEntries(
  (['novo', 'em_tratamento', 'resolvido', 'cancelado'] as const).map((e) => [
    e,
    CHAMADO_STATUS.filter((s) => etapaDoChamado(s) === e),
  ]),
) as Record<EtapaChamado, ChamadoStatus[]>;

export interface LinhaChamado {
  c: typeof chamados.$inferSelect;
  placa: string | null;
  filialId: string | null;
  departamentoId: string | null;
  categoriaNome: string | null;
  categoriaPrazoDias: number | null;
  autorId: string | null;
  autorNome: string | null;
}

type LinhaHistorico = Pick<
  typeof chamadoHistorico.$inferSelect,
  'em' | 'atorNome' | 'deStatus' | 'paraStatus' | 'responsavel' | 'texto'
>;

export function paraHistorico(h: LinhaHistorico): HistoricoResposta {
  return {
    em: h.em,
    atorNome: h.atorNome,
    deEtapa: h.deStatus ? etapaDoChamado(h.deStatus) : null,
    paraEtapa: h.paraStatus ? etapaDoChamado(h.paraStatus) : null,
    responsavel: h.responsavel,
    texto: h.texto,
  };
}

/** Monta a resposta (etapa, prazo e atraso calculados na leitura). */
export function paraChamado(
  l: LinhaChamado,
  evidencias: EvidenciaResposta[],
  historico: HistoricoResposta[],
  agora: Date,
): ChamadoResposta {
  const { c } = l;
  const etapa = etapaDoChamado(c.status);
  const prazoEm = c.prazoEm ?? new Date(c.abertoEm.getTime() + c.slaHoras * HORA_MS);
  return {
    id: c.id,
    veiculoId: c.veiculoId,
    abertoPor: c.abertoPor,
    canal: c.canal,
    categoria: c.categoria,
    prioridade: c.prioridade,
    status: c.status,
    slaHoras: c.slaHoras,
    responsavel: c.responsavel,
    descricao: c.descricao,
    abertoEm: c.abertoEm,
    resolvidoEm: c.resolvidoEm,
    idMensagem: c.idMensagem,
    atendimentoId: c.atendimentoId,
    temFoto: c.fotoChave !== null || evidencias.some((e) => e.tipo === 'foto'),
    fotoSha256: c.fotoSha256,
    simulado: c.simulado,
    protocolo: c.protocolo,
    etapa,
    categoriaId: c.categoriaId,
    categoriaNome: l.categoriaNome,
    prazoDias: l.categoriaPrazoDias ?? Math.max(1, Math.round(c.slaHoras / 24)),
    prazoEm,
    emTratamentoEm: c.emTratamentoEm,
    atrasado: estaAtrasado({ etapa, prazoEm, agora }),
    autor: l.autorId && l.autorNome ? { pessoaId: l.autorId, nome: l.autorNome } : null,
    placa: l.placa,
    filialId: l.filialId,
    departamentoId: l.departamentoId,
    evidencias,
    historico,
  };
}

type Executor = Pick<Db, 'select'>;

/** Maior código `OS-<dia>-NNNN` já usado no dia em chamados, atendimentos e OS manuais. */
export async function ultimoCodigoOsDoDia(db: Executor, dia: string): Promise<string | null> {
  const padrao = `OS-${dia}-%`;
  const [[c], [a], [o]] = await Promise.all([
    db
      .select({ codigo: max(chamados.protocolo) })
      .from(chamados)
      .where(like(chamados.protocolo, padrao)),
    db
      .select({ codigo: max(atendimentos.codigo) })
      .from(atendimentos)
      .where(like(atendimentos.codigo, padrao)),
    db
      .select({ codigo: max(ordensServico.codigo) })
      .from(ordensServico)
      .where(like(ordensServico.codigo, padrao)),
  ]);
  const codigos = [c?.codigo, a?.codigo, o?.codigo].filter((x): x is string => Boolean(x)).sort();
  return codigos.at(-1) ?? null;
}

const prazoSql = sql`coalesce(${chamados.prazoEm}, ${chamados.abertoEm} + ${chamados.slaHoras} * interval '1 hour')`;

/** Área do chamado: a do veículo; sem veículo, a de quem abriu (cadastro em `condutores`). */
const areaDoChamado = (veiculo: AnyColumn, autor: AnyColumn) =>
  sql<string | null>`case when ${chamados.veiculoId} is null then ${autor} else ${veiculo} end`;

/** Condição C4 da lista. `undefined` = sem restrição. */
export function condicaoDaVisao({ area, autorId }: VisaoChamados): SQL | undefined {
  const doVeiculo = condicaoDeArea(area, {
    empresaId: veiculos.empresaId,
    filialId: veiculos.filialId,
    departamentoId: veiculos.departamentoId,
  });
  if (!doVeiculo) return undefined;
  const doAutor = condicaoDeArea(area, {
    empresaId: condutores.empresaId,
    filialId: condutores.filialId,
    departamentoId: condutores.departamentoId,
  });
  const naArea = or(
    and(isNotNull(chamados.veiculoId), doVeiculo),
    and(isNull(chamados.veiculoId), doAutor),
  );
  return autorId ? or(naArea, eq(chamados.abertoPor, autorId)) : naArea;
}

@Injectable()
export class ChamadosRepositorioDrizzle extends ChamadosRepositorio {
  constructor(@Inject(DB) private readonly db: Db) {
    super();
  }

  async categorias() {
    return this.db
      .select({
        id: categoriasChamado.id,
        nome: categoriasChamado.nome,
        prazoDias: categoriasChamado.prazoDias,
        prioridade: categoriasChamado.prioridade,
        evidenciaObrigatoria: categoriasChamado.evidenciaObrigatoria,
      })
      .from(categoriasChamado)
      .where(eq(categoriasChamado.ativo, true))
      .orderBy(asc(categoriasChamado.ordem), asc(categoriasChamado.nome));
  }

  private consulta(db: Executor = this.db) {
    return db
      .select({
        c: chamados,
        placa: veiculos.placa,
        filialId: areaDoChamado(veiculos.filialId, condutores.filialId),
        departamentoId: areaDoChamado(veiculos.departamentoId, condutores.departamentoId),
        categoriaNome: categoriasChamado.nome,
        categoriaPrazoDias: categoriasChamado.prazoDias,
        autorId: condutores.id,
        autorNome: condutores.nome,
      })
      .from(chamados)
      .leftJoin(veiculos, eq(veiculos.id, chamados.veiculoId))
      .leftJoin(categoriasChamado, eq(categoriasChamado.id, chamados.categoriaId))
      .leftJoin(condutores, sql`${condutores.id}::text = ${chamados.abertoPor}`);
  }

  /** Junta evidências e histórico das linhas (duas consultas, não uma por chamado). */
  private async completar(linhas: LinhaChamado[], agora: Date, db: Executor = this.db) {
    if (linhas.length === 0) return [];
    const ids = linhas.map((l) => l.c.id);
    const [evs, hist] = await Promise.all([
      db
        .select()
        .from(chamadoEvidencias)
        .where(inArray(chamadoEvidencias.chamadoId, ids))
        .orderBy(asc(chamadoEvidencias.criadoEm)),
      db
        .select()
        .from(chamadoHistorico)
        .where(inArray(chamadoHistorico.chamadoId, ids))
        .orderBy(asc(chamadoHistorico.em)),
    ]);
    return linhas.map((l) =>
      paraChamado(
        l,
        evs
          .filter((e) => e.chamadoId === l.c.id)
          .map((e) => ({
            id: e.id,
            tipo: e.tipo,
            nome: e.nome,
            sha256: e.sha256,
            mimetype: e.mimetype,
            tamanhoBytes: e.tamanhoBytes,
            criadoEm: e.criadoEm,
          })),
        hist.filter((h) => h.chamadoId === l.c.id).map(paraHistorico),
        agora,
      ),
    );
  }

  async listar(f: FiltrosChamados, visao: VisaoChamados, agora: Date) {
    const fechado = inArray(chamados.status, ['resolvido', 'cancelado']);
    // prazoSql é expressão crua: o Date vai como texto ISO com cast explícito
    const agoraSql = sql`${agora.toISOString()}::timestamptz`;
    const atrasadoSql = and(not(fechado), lt(prazoSql, agoraSql));
    const condicoes: (SQL | undefined)[] = [
      f.veiculoId ? eq(chamados.veiculoId, f.veiculoId) : undefined,
      f.abertoPor ? eq(chamados.abertoPor, f.abertoPor) : undefined,
      f.status ? eq(chamados.status, f.status) : undefined,
      f.etapa ? inArray(chamados.status, STATUS_DA_ETAPA[f.etapa]) : undefined,
      f.atrasado === true ? atrasadoSql : undefined,
      f.atrasado === false ? or(fechado, gte(prazoSql, agoraSql)) : undefined,
      f.responsavel ? eq(chamados.responsavel, f.responsavel) : undefined,
      f.desde
        ? f.etapa === 'resolvido'
          ? gte(chamados.resolvidoEm, f.desde)
          : gte(chamados.abertoEm, f.desde)
        : undefined,
      f.atendimentoId ? eq(chamados.atendimentoId, f.atendimentoId) : undefined,
      // filialId/departamentoId do filtro já vêm dentro de `visao.area` (restringir)
      condicaoDaVisao(visao),
    ];
    const linhas = await this.consulta()
      .where(and(...condicoes))
      .orderBy(desc(chamados.abertoEm))
      .limit(f.limite)
      .offset(f.offset);
    return this.completar(linhas, agora);
  }

  async porId(id: string, agora: Date, db: Executor = this.db) {
    const linhas = await this.consulta(db).where(eq(chamados.id, id));
    const [chamado] = await this.completar(linhas, agora, db);
    return chamado ?? null;
  }

  async porIdMensagem(idMensagem: string, agora: Date) {
    const linhas = await this.consulta().where(eq(chamados.idMensagem, idMensagem));
    const [chamado] = await this.completar(linhas, agora);
    return chamado ?? null;
  }

  async criar(d: NovoChamado, agora: Date) {
    return this.db.transaction(async (tx) => {
      const protocolo = protocoloDoChamado(
        agora,
        await ultimoCodigoOsDoDia(tx, diaCodigoOs(agora)),
      );
      const foto = d.evidencias.find((e) => e.tipo === 'foto');
      await tx.insert(chamados).values({
        id: d.id,
        protocolo,
        veiculoId: d.veiculoId,
        abertoPor: d.abertoPor,
        canal: d.canal,
        categoria: d.categoria,
        categoriaId: d.categoriaId,
        prioridade: d.prioridade,
        slaHoras: d.slaHoras,
        prazoEm: d.prazoEm,
        descricao: d.descricao,
        abertoEm: agora,
        idMensagem: d.idMensagem,
        atendimentoId: d.atendimentoId,
        fotoChave: foto?.chave ?? null,
        fotoSha256: foto?.sha256 ?? null,
        criadoEm: agora,
        atualizadoEm: agora,
      });
      if (d.evidencias.length > 0) {
        await tx.insert(chamadoEvidencias).values(
          d.evidencias.map((e) => ({
            chamadoId: d.id,
            tipo: e.tipo,
            nome: e.nome,
            chave: e.chave,
            sha256: e.sha256,
            mimetype: e.mimetype,
            tamanhoBytes: e.tamanhoBytes,
            enviadoPor: d.enviadoPor,
            criadoEm: agora,
          })),
        );
      }
      await tx.insert(chamadoHistorico).values({ chamadoId: d.id, em: agora, ...d.abertura });
      return (await this.porId(d.id, agora, tx))!;
    });
  }

  async atualizar(id: string, m: MudancaChamado, evento: EventoHistorico, agora: Date) {
    return this.db.transaction(async (tx) => {
      await tx
        .update(chamados)
        .set({ ...m, atualizadoEm: agora })
        .where(eq(chamados.id, id));
      const [h] = await tx
        .insert(chamadoHistorico)
        .values({ chamadoId: id, em: agora, ...evento })
        .returning({ id: chamadoHistorico.id });
      return { chamado: (await this.porId(id, agora, tx))!, historicoId: h!.id };
    });
  }

  async evidencia(chamadoId: string, evidenciaId: string) {
    const [linha] = await this.db
      .select({
        chave: chamadoEvidencias.chave,
        mimetype: chamadoEvidencias.mimetype,
        nome: chamadoEvidencias.nome,
      })
      .from(chamadoEvidencias)
      .where(
        and(eq(chamadoEvidencias.id, evidenciaId), eq(chamadoEvidencias.chamadoId, chamadoId)),
      );
    return linha ?? null;
  }

  async contatoDoAutor(abertoPor: string) {
    if (!ehUuid(abertoPor)) return null;
    const [linha] = await this.db
      .select({ pessoaId: telefonesPessoa.condutorId, telefone: telefonesPessoa.telefone })
      .from(telefonesPessoa)
      .where(and(eq(telefonesPessoa.condutorId, abertoPor), eq(telefonesPessoa.principal, true)));
    return linha ?? null;
  }
}
