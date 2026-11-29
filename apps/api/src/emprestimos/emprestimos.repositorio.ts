// Empréstimo entre departamentos (F01, #45): leitura com os nomes já resolvidos e gravação com
// trava otimista (só muda se a situação ainda é a esperada). Posse do veículo em
// `posses_veiculo` direto aqui (o módulo utilizacoes não muda).
import {
  checklistFotos,
  checklists,
  condutores,
  departamentos,
  emprestimos,
  emprestimosHistorico,
  filiais,
  possesVeiculo,
  telefonesPessoa,
  usuarioDepartamentos,
  usuarios,
  veiculos,
  type Db,
} from '@frota/db';
import {
  EMPRESTIMO_SITUACOES_ATIVAS,
  type EmprestimoSituacao,
  type NivelCombustivel,
} from '@frota/domain';
import { Inject, Injectable } from '@nestjs/common';
import {
  and,
  asc,
  count,
  desc,
  eq,
  inArray,
  isNull,
  notInArray,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { DB } from '../core/tokens';

export interface EmprestimoLinha {
  id: string;
  numero: number;
  criadoEm: Date;
  veiculoId: string;
  placa: string;
  modelo: string;
  kmAtualVeiculo: number;
  filialId: string;
  filialNome: string;
  departamentoOrigemId: string;
  departamentoOrigemNome: string;
  filialDestinoId: string;
  filialDestinoNome: string;
  departamentoDestinoId: string;
  departamentoDestinoNome: string;
  /** `usuarios.id` de quem pediu (null = seed ou sessão de desenvolvimento). */
  solicitadoPor: string | null;
  solicitanteNome: string | null;
  /** Cadastro da pessoa que pediu (para o aviso). */
  solicitantePessoaId: string | null;
  condutorId: string;
  condutorNome: string;
  dias: number;
  motivo: string;
  situacao: EmprestimoSituacao;
  autorizadoPor: string | null;
  autorizadoEm: Date | null;
  motivoRecusa: string | null;
  saidaExecutorId: string | null;
  saidaExecutorNome: string | null;
  saidaDesignadoPor: string | null;
  saidaDesignadoPorNome: string | null;
  saidaChecklistId: string | null;
  saidaKm: number | null;
  saidaNivelCombustivel: NivelCombustivel | null;
  saidaProblemas: string[];
  saidaEm: Date | null;
  devolucaoPrevistaEm: Date | null;
  devolucaoExecutorId: string | null;
  devolucaoExecutorNome: string | null;
  devolucaoDesignadoPor: string | null;
  devolucaoChecklistId: string | null;
  devolucaoKm: number | null;
  devolucaoNivelCombustivel: NivelCombustivel | null;
  devolucaoProblemas: string[];
  devolvidoEm: Date | null;
  kmRodados: number | null;
  problemasNovos: string[];
  posseId: string | null;
}

export interface FiltroEmprestimos {
  situacao?: EmprestimoSituacao;
  /** Origem ou destino. */
  departamentoId?: string;
  veiculoId?: string;
  /** Tarefas: executor da etapa pendente. */
  executorId?: string;
  /** Veículos emprestados (situação emprestado/devolução pendente) a estes departamentos. */
  emprestadosPara?: string[];
}

export interface VeiculoEmprestimo {
  id: string;
  placa: string;
  modelo: string;
  kmAtual: number;
  filialId: string;
  filialNome: string;
  departamentoId: string | null;
  departamentoNome: string | null;
  situacao: string;
  cartaoStatus: 'liberado' | 'bloqueado';
}

export interface PessoaEquipe {
  id: string;
  nome: string;
  ativo: boolean;
  filialId: string;
  departamentoId: string | null;
}

export interface GestorDeSetor {
  pessoaId: string;
  nome: string;
  filialId: string;
  /** `undefined` = sem setores marcados: a filial inteira. */
  departamentoIds: string[] | undefined;
}

export interface NovoEmprestimo {
  veiculoId: string;
  filialId: string;
  departamentoOrigemId: string;
  filialDestinoId: string;
  departamentoDestinoId: string;
  solicitadoPor: string | null;
  condutorId: string;
  dias: number;
  motivo: string;
}

export type MudancaEmprestimo = Partial<
  Omit<typeof emprestimos.$inferInsert, 'id' | 'numero' | 'criadoEm'>
>;

export interface EntradaHistorico {
  atorId: string;
  situacao: EmprestimoSituacao;
  texto: string;
  ocorridoEm: Date;
}

export interface ResumoChecklist {
  fotos: number;
  observacoes: string | null;
}

export abstract class EmprestimosRepositorio {
  abstract listar(filtro: FiltroEmprestimos): Promise<EmprestimoLinha[]>;
  abstract porId(id: string): Promise<EmprestimoLinha | null>;
  abstract historico(id: string): Promise<{ ocorridoEm: Date; texto: string }[]>;
  /** Insere com a primeira linha do histórico; devolve o id. */
  abstract inserir(dados: NovoEmprestimo, historico: EntradaHistorico): Promise<string>;
  /** Muda só se a situação ainda é `de` (false = outra pessoa mexeu antes). */
  abstract atualizar(
    id: string,
    de: EmprestimoSituacao,
    mudanca: MudancaEmprestimo,
    historico: EntradaHistorico,
  ): Promise<boolean>;
  abstract veiculo(id: string): Promise<VeiculoEmprestimo | null>;
  /** Veículos em uso com departamento (todas as filiais ou só uma). */
  abstract veiculos(filialId?: string): Promise<VeiculoEmprestimo[]>;
  /** Veículos com empréstimo ativo. */
  abstract comEmprestimoAtivo(veiculoIds: string[]): Promise<Set<string>>;
  abstract pessoa(id: string): Promise<PessoaEquipe | null>;
  abstract departamento(id: string): Promise<{ id: string; nome: string; ativo: boolean } | null>;
  abstract equipe(
    departamentoId: string,
    filialId?: string,
  ): Promise<{ id: string; nome: string }[]>;
  abstract gestoresDasFiliais(filialIds: string[]): Promise<GestorDeSetor[]>;
  abstract gestoresFrota(): Promise<{ pessoaId: string; nome: string }[]>;
  /** Telefone principal (E.164) por pessoa. */
  abstract telefones(pessoaIds: string[]): Promise<Map<string, string>>;
  /** Fecha a posse aberta do veículo (se houver) e abre a de quem vai usar. */
  abstract abrirPosse(dados: {
    veiculoId: string;
    condutorId: string;
    inicio: Date;
    kmInicio: number;
  }): Promise<string>;
  abstract fecharPosse(posseId: string, fim: Date, kmFim: number): Promise<void>;
  abstract resumoChecklists(ids: string[]): Promise<Map<string, ResumoChecklist>>;
}

const filialOrigem = alias(filiais, 'filial_origem');
const filialDestino = alias(filiais, 'filial_destino');
const deptoOrigem = alias(departamentos, 'depto_origem');
const deptoDestino = alias(departamentos, 'depto_destino');
const condutor = alias(condutores, 'condutor');
const execSaida = alias(condutores, 'exec_saida');
const execDevolucao = alias(condutores, 'exec_devolucao');
const solicitante = alias(usuarios, 'solicitante');
const designouSaida = alias(usuarios, 'designou_saida');

const ATIVAS = [...EMPRESTIMO_SITUACOES_ATIVAS];

const ehGestorFilial = sql`(${condutores.papel} = 'gestor_filial' OR EXISTS (
  SELECT 1 FROM ${usuarios} u WHERE u.condutor_id = ${condutores.id}
  AND (u.papel = 'gestor_filial' OR u.papeis_logto @> '["gestor_filial"]'::jsonb)))`;
const ehGestorFrota = sql`(${condutores.papel} = 'gestao_frota' OR EXISTS (
  SELECT 1 FROM ${usuarios} u WHERE u.condutor_id = ${condutores.id}
  AND (u.papel = 'gestao_frota' OR u.papeis_logto @> '["gestao_frota"]'::jsonb)))`;

@Injectable()
export class EmprestimosRepositorioDrizzle extends EmprestimosRepositorio {
  constructor(@Inject(DB) private readonly db: Db) {
    super();
  }

  private consulta() {
    const e = emprestimos;
    return this.db
      .select({
        id: e.id,
        numero: e.numero,
        criadoEm: e.criadoEm,
        veiculoId: e.veiculoId,
        placa: veiculos.placa,
        modelo: veiculos.modelo,
        kmAtualVeiculo: veiculos.kmAtual,
        filialId: e.filialId,
        filialNome: filialOrigem.nome,
        departamentoOrigemId: e.departamentoOrigemId,
        departamentoOrigemNome: deptoOrigem.nome,
        filialDestinoId: e.filialDestinoId,
        filialDestinoNome: filialDestino.nome,
        departamentoDestinoId: e.departamentoDestinoId,
        departamentoDestinoNome: deptoDestino.nome,
        solicitadoPor: e.solicitadoPor,
        solicitanteNome: solicitante.nome,
        solicitantePessoaId: solicitante.condutorId,
        condutorId: e.condutorId,
        condutorNome: condutor.nome,
        dias: e.dias,
        motivo: e.motivo,
        situacao: e.situacao,
        autorizadoPor: e.autorizadoPor,
        autorizadoEm: e.autorizadoEm,
        motivoRecusa: e.motivoRecusa,
        saidaExecutorId: e.saidaExecutorId,
        saidaExecutorNome: execSaida.nome,
        saidaDesignadoPor: e.saidaDesignadoPor,
        saidaDesignadoPorNome: designouSaida.nome,
        saidaChecklistId: e.saidaChecklistId,
        saidaKm: e.saidaKm,
        saidaNivelCombustivel: e.saidaNivelCombustivel,
        saidaProblemas: e.saidaProblemas,
        saidaEm: e.saidaEm,
        devolucaoPrevistaEm: e.devolucaoPrevistaEm,
        devolucaoExecutorId: e.devolucaoExecutorId,
        devolucaoExecutorNome: execDevolucao.nome,
        devolucaoDesignadoPor: e.devolucaoDesignadoPor,
        devolucaoChecklistId: e.devolucaoChecklistId,
        devolucaoKm: e.devolucaoKm,
        devolucaoNivelCombustivel: e.devolucaoNivelCombustivel,
        devolucaoProblemas: e.devolucaoProblemas,
        devolvidoEm: e.devolvidoEm,
        kmRodados: e.kmRodados,
        problemasNovos: e.problemasNovos,
        posseId: e.posseId,
      })
      .from(e)
      .innerJoin(veiculos, eq(veiculos.id, e.veiculoId))
      .innerJoin(filialOrigem, eq(filialOrigem.id, e.filialId))
      .innerJoin(filialDestino, eq(filialDestino.id, e.filialDestinoId))
      .innerJoin(deptoOrigem, eq(deptoOrigem.id, e.departamentoOrigemId))
      .innerJoin(deptoDestino, eq(deptoDestino.id, e.departamentoDestinoId))
      .innerJoin(condutor, eq(condutor.id, e.condutorId))
      .leftJoin(execSaida, eq(execSaida.id, e.saidaExecutorId))
      .leftJoin(execDevolucao, eq(execDevolucao.id, e.devolucaoExecutorId))
      .leftJoin(solicitante, eq(solicitante.id, e.solicitadoPor))
      .leftJoin(designouSaida, eq(designouSaida.logtoId, e.saidaDesignadoPor))
      .$dynamic();
  }

  async listar(f: FiltroEmprestimos): Promise<EmprestimoLinha[]> {
    const e = emprestimos;
    const condicoes: (SQL | undefined)[] = [
      f.situacao ? eq(e.situacao, f.situacao) : undefined,
      f.veiculoId ? eq(e.veiculoId, f.veiculoId) : undefined,
      f.departamentoId
        ? or(
            eq(e.departamentoOrigemId, f.departamentoId),
            eq(e.departamentoDestinoId, f.departamentoId),
          )
        : undefined,
      f.executorId
        ? or(
            and(eq(e.situacao, 'saida_pendente'), eq(e.saidaExecutorId, f.executorId)),
            and(eq(e.situacao, 'devolucao_pendente'), eq(e.devolucaoExecutorId, f.executorId)),
          )
        : undefined,
      f.emprestadosPara
        ? and(
            inArray(e.situacao, ['emprestado', 'devolucao_pendente']),
            f.emprestadosPara.length
              ? inArray(e.departamentoDestinoId, f.emprestadosPara)
              : sql`false`,
          )
        : undefined,
    ];
    return this.consulta()
      .where(and(...condicoes))
      .orderBy(desc(e.numero))
      .limit(500);
  }

  async porId(id: string) {
    const [linha] = await this.consulta().where(eq(emprestimos.id, id));
    return linha ?? null;
  }

  async historico(id: string) {
    return this.db
      .select({ ocorridoEm: emprestimosHistorico.ocorridoEm, texto: emprestimosHistorico.texto })
      .from(emprestimosHistorico)
      .where(eq(emprestimosHistorico.emprestimoId, id))
      .orderBy(asc(emprestimosHistorico.ocorridoEm));
  }

  async inserir(dados: NovoEmprestimo, h: EntradaHistorico) {
    return this.db.transaction(async (tx) => {
      const [novo] = await tx
        .insert(emprestimos)
        .values({
          ...dados,
          situacao: h.situacao,
          criadoEm: h.ocorridoEm,
          atualizadoEm: h.ocorridoEm,
        })
        .returning({ id: emprestimos.id });
      await tx.insert(emprestimosHistorico).values({ ...h, emprestimoId: novo!.id });
      return novo!.id;
    });
  }

  async atualizar(
    id: string,
    de: EmprestimoSituacao,
    mudanca: MudancaEmprestimo,
    h: EntradaHistorico,
  ) {
    return this.db.transaction(async (tx) => {
      const linhas = await tx
        .update(emprestimos)
        .set({ ...mudanca, atualizadoEm: h.ocorridoEm })
        .where(and(eq(emprestimos.id, id), eq(emprestimos.situacao, de)))
        .returning({ id: emprestimos.id });
      if (!linhas.length) return false;
      await tx.insert(emprestimosHistorico).values({ ...h, emprestimoId: id });
      return true;
    });
  }

  private consultaVeiculos() {
    return this.db
      .select({
        id: veiculos.id,
        placa: veiculos.placa,
        modelo: veiculos.modelo,
        kmAtual: veiculos.kmAtual,
        filialId: veiculos.filialId,
        filialNome: filiais.nome,
        departamentoId: veiculos.departamentoId,
        departamentoNome: departamentos.nome,
        situacao: veiculos.situacao,
        cartaoStatus: veiculos.cartaoStatus,
      })
      .from(veiculos)
      .innerJoin(filiais, eq(filiais.id, veiculos.filialId))
      .leftJoin(departamentos, eq(departamentos.id, veiculos.departamentoId))
      .$dynamic();
  }

  async veiculo(id: string) {
    const [v] = await this.consultaVeiculos().where(eq(veiculos.id, id));
    return v ?? null;
  }

  async veiculos(filialId?: string) {
    return this.consultaVeiculos()
      .where(
        and(
          filialId ? eq(veiculos.filialId, filialId) : undefined,
          notInArray(veiculos.situacao, ['inativo', 'sinistrado']),
          sql`${veiculos.departamentoId} IS NOT NULL`,
        ),
      )
      .orderBy(asc(filiais.nome), asc(veiculos.placa));
  }

  async comEmprestimoAtivo(veiculoIds: string[]) {
    if (!veiculoIds.length) return new Set<string>();
    const linhas = await this.db
      .select({ veiculoId: emprestimos.veiculoId })
      .from(emprestimos)
      .where(
        and(inArray(emprestimos.veiculoId, veiculoIds), inArray(emprestimos.situacao, ATIVAS)),
      );
    return new Set(linhas.map((l) => l.veiculoId));
  }

  async pessoa(id: string) {
    const [p] = await this.db
      .select({
        id: condutores.id,
        nome: condutores.nome,
        ativo: condutores.ativo,
        filialId: condutores.filialId,
        departamentoId: condutores.departamentoId,
      })
      .from(condutores)
      .where(eq(condutores.id, id));
    return p ?? null;
  }

  async departamento(id: string) {
    const [d] = await this.db
      .select({ id: departamentos.id, nome: departamentos.nome, ativo: departamentos.ativo })
      .from(departamentos)
      .where(eq(departamentos.id, id));
    return d ?? null;
  }

  async equipe(departamentoId: string, filialId?: string) {
    return this.db
      .select({ id: condutores.id, nome: condutores.nome })
      .from(condutores)
      .where(
        and(
          eq(condutores.ativo, true),
          eq(condutores.departamentoId, departamentoId),
          filialId ? eq(condutores.filialId, filialId) : undefined,
        ),
      )
      .orderBy(asc(condutores.nome))
      .limit(500);
  }

  async gestoresDasFiliais(filialIds: string[]) {
    if (!filialIds.length) return [];
    const gestores = await this.db
      .select({ pessoaId: condutores.id, nome: condutores.nome, filialId: condutores.filialId })
      .from(condutores)
      .where(
        and(eq(condutores.ativo, true), inArray(condutores.filialId, filialIds), ehGestorFilial),
      )
      .orderBy(asc(condutores.nome));
    const ids = gestores.map((g) => g.pessoaId);
    const setores = ids.length
      ? await this.db
          .select({
            pessoaId: usuarios.condutorId,
            departamentoId: usuarioDepartamentos.departamentoId,
          })
          .from(usuarioDepartamentos)
          .innerJoin(usuarios, eq(usuarios.id, usuarioDepartamentos.usuarioId))
          .where(inArray(usuarios.condutorId, ids))
      : [];
    return gestores.map((g): GestorDeSetor => {
      const deps = setores.filter((s) => s.pessoaId === g.pessoaId).map((s) => s.departamentoId);
      return { ...g, departamentoIds: deps.length ? [...new Set(deps)] : undefined };
    });
  }

  async gestoresFrota() {
    return this.db
      .select({ pessoaId: condutores.id, nome: condutores.nome })
      .from(condutores)
      .where(and(eq(condutores.ativo, true), ehGestorFrota))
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

  async abrirPosse(d: { veiculoId: string; condutorId: string; inicio: Date; kmInicio: number }) {
    return this.db.transaction(async (tx) => {
      await tx
        .update(possesVeiculo)
        .set({ fim: d.inicio, kmFim: d.kmInicio, atualizadoEm: d.inicio })
        .where(and(eq(possesVeiculo.veiculoId, d.veiculoId), isNull(possesVeiculo.fim)));
      const [posse] = await tx
        .insert(possesVeiculo)
        .values({ ...d, criadoEm: d.inicio, atualizadoEm: d.inicio })
        .returning({ id: possesVeiculo.id });
      return posse!.id;
    });
  }

  async fecharPosse(posseId: string, fim: Date, kmFim: number) {
    await this.db
      .update(possesVeiculo)
      .set({ fim, kmFim, atualizadoEm: fim })
      .where(and(eq(possesVeiculo.id, posseId), isNull(possesVeiculo.fim)));
  }

  async resumoChecklists(ids: string[]) {
    if (!ids.length) return new Map<string, ResumoChecklist>();
    const linhas = await this.db
      .select({
        id: checklists.id,
        observacoes: checklists.observacoes,
        fotos: count(checklistFotos.id),
      })
      .from(checklists)
      .leftJoin(checklistFotos, eq(checklistFotos.checklistId, checklists.id))
      .where(inArray(checklists.id, ids))
      .groupBy(checklists.id, checklists.observacoes);
    return new Map(
      linhas.map((l) => [l.id, { fotos: Number(l.fotos), observacoes: l.observacoes }]),
    );
  }
}
