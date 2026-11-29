// F04/C2: leituras do checklist semanal por veículo, destinatários dos avisos, deduplicação
// dos avisos (checklist_avisos) e a trava do tick (advisory lock).
import {
  checklistAvisos,
  checklistFotos,
  checklists,
  condutores,
  departamentos,
  possesVeiculo,
  telefonesPessoa,
  veiculos,
  type Db,
} from '@frota/db';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, gt, gte, inArray, isNull, lte, ne, or, type SQL } from 'drizzle-orm';
import { CONEXAO, type Conexao } from '../../core/tokens';
import { SITUACOES_ENTREGUE } from '../checklists.repositorio';
import { usuariosDoVeiculo, type PessoaAviso } from './destinatarios';

export interface FiltroVeiculosSemana {
  veiculoId?: string;
  /** `undefined` = sem restrição; `[]` = nenhum veículo. */
  empresaIds?: string[];
  filialIds?: string[];
  departamentoIds?: string[];
  /** Só os veículos em que esta pessoa é usuária (condutor fixo ou posse aberta). */
  usuarioPessoaId?: string;
}

export interface PendenteSemana {
  checklistId: string;
  enviadoEm: Date;
  aprovacaoAte: Date;
}

/** Tudo que o status semanal de um veículo precisa, numa leitura. */
export interface VeiculoSemana {
  id: string;
  placa: string;
  modelo: string;
  departamento: string | null;
  departamentoId: string | null;
  filialId: string;
  cartaoStatus: 'liberado' | 'bloqueado';
  cartaoMotivo: string | null;
  usuarios: PessoaAviso[];
  entreguesEm: Date[];
  pendente: PendenteSemana | null;
  ultimoChecklistId: string | null;
  fotosRefazer: string[];
  /** Recusado pela gestão e ainda não refeito (nenhum checklist válido mais novo). */
  recusa: { checklistId: string; motivo: string; recusadoEm: Date } | null;
}

export interface PessoaAprovadora {
  id: string;
  ativo: boolean;
  papel: string;
  filialId: string;
}

export interface AvisoReservado {
  idEvento: string;
  tipo: string;
  veiculoId: string;
}

export type ResultadoTrava<T> = { executou: true; valor: T } | { executou: false };

/** Chave do pg_advisory_lock do tick (constante do projeto: "F04C"). */
export const TRAVA_TICK = 0x46303443;

export abstract class ChecklistSemanalRepositorio {
  /** Veículos `ativo`/`bloqueado` com entregas desde `desde` e o pendente em aprovação. */
  abstract veiculos(
    filtro: FiltroVeiculosSemana,
    desde: Date,
    agora: Date,
  ): Promise<VeiculoSemana[]>;
  /** Checklists `em_aprovacao` com `aprovacao_ate <= agora`. */
  abstract pendentesVencidos(agora: Date): Promise<{ checklistId: string; veiculoId: string }[]>;
  /** Pessoas ativas com papel `gestor_filial` na filial. */
  abstract gestores(filialId: string): Promise<PessoaAviso[]>;
  /** Telefone principal (E.164) por pessoa; quem não tem fica fora do mapa. */
  abstract telefones(pessoaIds: string[]): Promise<Map<string, string>>;
  abstract pessoa(pessoaId: string): Promise<PessoaAprovadora | null>;
  /** INSERT ... ON CONFLICT DO NOTHING; devolve os `idEvento` que entraram agora. */
  abstract reservarAvisos(avisos: AvisoReservado[]): Promise<string[]>;
  /** Apaga reservas (o agente falhou: o próximo tick tenta de novo). */
  abstract desfazerAvisos(idsEvento: string[]): Promise<void>;
  /** Roda `fn` com pg_try_advisory_lock; outra execução em andamento = não executa. */
  abstract comTrava<T>(fn: () => Promise<T>): Promise<ResultadoTrava<T>>;
}

const vazio = (lista?: string[]) => lista !== undefined && lista.length === 0;

/** Posição → situação da foto mais nova; recusada = refazer. */
function fotosARefazer(fotos: { posicao: string; validacaoIa: string }[]): string[] {
  const ultima = new Map<string, string>();
  for (const f of fotos) ultima.set(f.posicao, f.validacaoIa); // fotos em ordem crescente
  return [...ultima].filter(([, s]) => s === 'recusada').map(([posicao]) => posicao);
}

@Injectable()
export class ChecklistSemanalRepositorioDrizzle extends ChecklistSemanalRepositorio {
  private readonly db: Db;

  constructor(@Inject(CONEXAO) private readonly conexao: Conexao) {
    super();
    this.db = conexao.db;
  }

  async veiculos(f: FiltroVeiculosSemana, desde: Date, agora: Date): Promise<VeiculoSemana[]> {
    if (vazio(f.empresaIds) || vazio(f.filialIds) || vazio(f.departamentoIds)) return [];
    const possesAbertas = (v: SQL | undefined) =>
      and(v, or(isNull(possesVeiculo.fim), gt(possesVeiculo.fim, agora)));
    const onde = and(
      inArray(veiculos.situacao, ['ativo', 'bloqueado']),
      f.veiculoId ? eq(veiculos.id, f.veiculoId) : undefined,
      f.empresaIds ? inArray(veiculos.empresaId, f.empresaIds) : undefined,
      f.filialIds ? inArray(veiculos.filialId, f.filialIds) : undefined,
      f.departamentoIds ? inArray(veiculos.departamentoId, f.departamentoIds) : undefined,
      f.usuarioPessoaId
        ? or(
            eq(veiculos.condutorId, f.usuarioPessoaId),
            inArray(
              veiculos.id,
              this.db
                .select({ id: possesVeiculo.veiculoId })
                .from(possesVeiculo)
                .where(possesAbertas(eq(possesVeiculo.condutorId, f.usuarioPessoaId))),
            ),
          )
        : undefined,
    );
    const linhas = await this.db
      .select({
        id: veiculos.id,
        placa: veiculos.placa,
        modelo: veiculos.modelo,
        filialId: veiculos.filialId,
        departamentoId: veiculos.departamentoId,
        departamento: departamentos.nome,
        cartaoStatus: veiculos.cartaoStatus,
        cartaoMotivo: veiculos.cartaoMotivo,
        condutorId: veiculos.condutorId,
        condutorNome: condutores.nome,
      })
      .from(veiculos)
      .leftJoin(departamentos, eq(departamentos.id, veiculos.departamentoId))
      .leftJoin(condutores, eq(condutores.id, veiculos.condutorId))
      .where(onde)
      .orderBy(asc(veiculos.placa));
    if (!linhas.length) return [];
    const ids = linhas.map((l) => l.id);

    const [posses, recentes, ultimos, recusados] = await Promise.all([
      this.db
        .select({
          veiculoId: possesVeiculo.veiculoId,
          pessoaId: possesVeiculo.condutorId,
          nome: condutores.nome,
        })
        .from(possesVeiculo)
        .innerJoin(condutores, eq(condutores.id, possesVeiculo.condutorId))
        .where(possesAbertas(inArray(possesVeiculo.veiculoId, ids)))
        .orderBy(asc(possesVeiculo.inicio)),
      this.db
        .select({
          id: checklists.id,
          veiculoId: checklists.veiculoId,
          criadoEm: checklists.criadoEm,
          prazoSituacao: checklists.prazoSituacao,
          aprovacaoAte: checklists.aprovacaoAte,
        })
        .from(checklists)
        .where(
          and(
            inArray(checklists.veiculoId, ids),
            or(
              and(
                gte(checklists.criadoEm, desde),
                inArray(checklists.prazoSituacao, [...SITUACOES_ENTREGUE]),
              ),
              eq(checklists.prazoSituacao, 'em_aprovacao'),
            ),
          ),
        )
        .orderBy(desc(checklists.criadoEm)),
      // o mais recente válido de cada veículo, mesmo fora da janela (checklist_id e última
      // entrega); recusado pela gestão não conta
      this.db
        .selectDistinctOn([checklists.veiculoId], {
          id: checklists.id,
          veiculoId: checklists.veiculoId,
          criadoEm: checklists.criadoEm,
          prazoSituacao: checklists.prazoSituacao,
        })
        .from(checklists)
        .where(and(inArray(checklists.veiculoId, ids), ne(checklists.prazoSituacao, 'recusado')))
        .orderBy(checklists.veiculoId, desc(checklists.criadoEm)),
      // o recusado mais recente da janela (pendência "refaça" do condutor)
      this.db
        .selectDistinctOn([checklists.veiculoId], {
          id: checklists.id,
          veiculoId: checklists.veiculoId,
          criadoEm: checklists.criadoEm,
          recusadoEm: checklists.recusadoEm,
          motivoRecusa: checklists.motivoRecusa,
        })
        .from(checklists)
        .where(
          and(
            inArray(checklists.veiculoId, ids),
            eq(checklists.prazoSituacao, 'recusado'),
            gte(checklists.criadoEm, desde),
          ),
        )
        .orderBy(checklists.veiculoId, desc(checklists.criadoEm)),
    ]);
    const fotos = ultimos.length
      ? await this.db
          .select({
            checklistId: checklistFotos.checklistId,
            posicao: checklistFotos.posicao,
            validacaoIa: checklistFotos.validacaoIa,
          })
          .from(checklistFotos)
          .where(
            inArray(
              checklistFotos.checklistId,
              ultimos.map((u) => u.id),
            ),
          )
          .orderBy(asc(checklistFotos.criadoEm))
      : [];

    return linhas.map((l) => {
      const doVeiculo = recentes.filter((c) => c.veiculoId === l.id);
      const ultimo = ultimos.find((u) => u.veiculoId === l.id);
      const recusado = recusados.find((r) => r.veiculoId === l.id);
      const refeito = ultimo && recusado && ultimo.criadoEm > recusado.criadoEm;
      const pendente = doVeiculo.find((c) => c.prazoSituacao === 'em_aprovacao' && c.aprovacaoAte);
      const entreguesEm = doVeiculo
        .filter((c) => c.prazoSituacao !== 'em_aprovacao')
        .map((c) => c.criadoEm);
      if (ultimo && ultimo.prazoSituacao !== 'em_aprovacao') entreguesEm.push(ultimo.criadoEm);
      return {
        id: l.id,
        placa: l.placa,
        modelo: l.modelo,
        departamento: l.departamento,
        departamentoId: l.departamentoId,
        filialId: l.filialId,
        cartaoStatus: l.cartaoStatus,
        cartaoMotivo: l.cartaoMotivo,
        usuarios: usuariosDoVeiculo(
          l.condutorId && l.condutorNome ? { pessoaId: l.condutorId, nome: l.condutorNome } : null,
          posses.filter((p) => p.veiculoId === l.id),
        ),
        entreguesEm,
        pendente: pendente
          ? {
              checklistId: pendente.id,
              enviadoEm: pendente.criadoEm,
              aprovacaoAte: pendente.aprovacaoAte!,
            }
          : null,
        ultimoChecklistId: ultimo?.id ?? null,
        fotosRefazer: ultimo ? fotosARefazer(fotos.filter((x) => x.checklistId === ultimo.id)) : [],
        recusa:
          recusado && !refeito
            ? {
                checklistId: recusado.id,
                motivo: recusado.motivoRecusa ?? '',
                recusadoEm: recusado.recusadoEm ?? recusado.criadoEm,
              }
            : null,
      };
    });
  }

  async pendentesVencidos(agora: Date) {
    return this.db
      .select({ checklistId: checklists.id, veiculoId: checklists.veiculoId })
      .from(checklists)
      .where(and(eq(checklists.prazoSituacao, 'em_aprovacao'), lte(checklists.aprovacaoAte, agora)))
      .orderBy(asc(checklists.aprovacaoAte));
  }

  async gestores(filialId: string) {
    return this.db
      .select({ pessoaId: condutores.id, nome: condutores.nome })
      .from(condutores)
      .where(
        and(
          eq(condutores.papel, 'gestor_filial'),
          eq(condutores.ativo, true),
          eq(condutores.filialId, filialId),
        ),
      )
      .orderBy(asc(condutores.nome));
  }

  async telefones(pessoaIds: string[]) {
    if (!pessoaIds.length) return new Map<string, string>();
    const linhas = await this.db
      .select({ pessoaId: telefonesPessoa.condutorId, telefone: telefonesPessoa.telefone })
      .from(telefonesPessoa)
      .where(
        and(inArray(telefonesPessoa.condutorId, pessoaIds), eq(telefonesPessoa.principal, true)),
      );
    return new Map(linhas.map((l) => [l.pessoaId, l.telefone]));
  }

  async pessoa(pessoaId: string) {
    const [p] = await this.db
      .select({
        id: condutores.id,
        ativo: condutores.ativo,
        papel: condutores.papel,
        filialId: condutores.filialId,
      })
      .from(condutores)
      .where(eq(condutores.id, pessoaId));
    return p ?? null;
  }

  async reservarAvisos(avisos: AvisoReservado[]) {
    if (!avisos.length) return [];
    const linhas = await this.db
      .insert(checklistAvisos)
      .values(avisos)
      .onConflictDoNothing()
      .returning({ idEvento: checklistAvisos.idEvento });
    return linhas.map((l) => l.idEvento);
  }

  async desfazerAvisos(idsEvento: string[]) {
    if (!idsEvento.length) return;
    await this.db.delete(checklistAvisos).where(inArray(checklistAvisos.idEvento, idsEvento));
  }

  async comTrava<T>(fn: () => Promise<T>): Promise<ResultadoTrava<T>> {
    // trava de sessão: precisa da MESMA conexão para pegar e soltar
    const reservada = await this.conexao.sql.reserve();
    try {
      const [linha] = await reservada<
        { ok: boolean }[]
      >`select pg_try_advisory_lock(${TRAVA_TICK}::bigint) as ok`;
      if (!linha?.ok) return { executou: false };
      try {
        return { executou: true, valor: await fn() };
      } finally {
        await reservada`select pg_advisory_unlock(${TRAVA_TICK}::bigint)`;
      }
    } finally {
      reservada.release();
    }
  }
}
