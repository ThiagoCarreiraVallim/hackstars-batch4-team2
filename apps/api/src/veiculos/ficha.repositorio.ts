import {
  abastecimentos,
  auditLog,
  chamados,
  checklists,
  condutores,
  contratos,
  departamentos,
  documentos,
  filiais,
  intervalosRevisao,
  registrosKm,
  revisoesProgramadas,
  subunidades,
  tanquesModelo,
  telefonesPessoa,
  usuarios,
  veiculoCondutores,
  veiculos,
  type Db,
} from '@frota/db';
import type {
  CARTAO_STATUS,
  ChecklistPrazoSituacao,
  Combustivel,
  ContratoTipo,
  RevisaoSituacao,
  VeiculoSituacao,
  VinculoPrime,
} from '@frota/domain';
import { Inject, Injectable } from '@nestjs/common';
import {
  and,
  asc,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  isNotNull,
  ne,
  notInArray,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import type { Escopo } from '../auth/escopo';
import { DB } from '../core/tokens';
import type { FiltrosGestao, IntervaloRevisao, IntervaloRevisaoEntrada } from './ficha.schema';

type CartaoStatus = (typeof CARTAO_STATUS)[number];

/** O que a lista e a ficha leem do veículo (uma linha por veículo, com nomes da estrutura). */
export interface VeiculoBase {
  id: string;
  placa: string;
  marca: string;
  modelo: string;
  ano: number | null;
  situacao: VeiculoSituacao;
  combustivel: Combustivel | null;
  capacidadeTanqueL: number | null;
  kmAtual: number;
  empresaId: string | null;
  filialId: string;
  filialNome: string;
  departamentoId: string | null;
  departamentoNome: string | null;
  vinculo: VinculoPrime | null;
  contrato: ContratoTipo | null;
  cartaoStatus: CartaoStatus;
  cartaoMotivo: string | null;
  primeAtualizadoEm: Date | null;
}

export interface VinculoLinha {
  veiculoId: string;
  pessoaId: string;
  nome: string;
  principal: boolean;
}

export interface LeituraVeiculo {
  veiculoId: string;
  em: Date;
  km: number;
}

export interface DocumentoCrlv {
  id: string;
  veiculoId: string;
  placa: string;
  vencimento: Date | null;
  /** Exercício (ano) do CRLV, guardado em `documentos.descricao`. */
  exercicio: string | null;
  url: string | null;
  sha256: string | null;
  mimetype: string | null;
  enviadoEm: Date | null;
  /** `veiculos.crlv_disponivel`: fonte única da liberação ao condutor (#44, #49). */
  liberadoCondutor: boolean;
}

export interface NovoCrlv {
  id: string;
  veiculoId: string;
  vencimento: Date;
  exercicio: string | null;
  url: string;
  sha256: string;
  mimetype: string;
  enviadoEm: Date;
  liberadoCondutor: boolean;
}

export interface AbastecimentoFicha {
  ocorridoEm: Date;
  litros: number;
  valor: number;
  km: number | null;
  status: 'aprovado' | 'recusado';
}

export interface CondutorFichaLinha {
  pessoaId: string;
  nome: string;
  principal: boolean;
  cargo: string | null;
  departamento: string | null;
  cnhValidade: Date | null;
  /** E.164 como no banco; o service mascara. */
  telefones: string[];
  checklists90d: number;
  abastecimentos90d: number;
}

export type EventoBruto =
  | {
      tipo: 'checklist';
      em: Date;
      nome: string | null;
      prazoSituacao: ChecklistPrazoSituacao;
      revisao: RevisaoSituacao;
    }
  | {
      tipo: 'abastecimento';
      em: Date;
      litros: number;
      posto: string;
      valor: number;
      status: 'aprovado' | 'recusado';
      motivoRecusa: string | null;
    }
  | { tipo: 'chamado'; em: Date; id: string; categoria: string }
  | { tipo: 'auditoria'; em: Date; acao: string; ator: string | null };

/** Acesso a dados da lista de gestão, da ficha, dos vínculos e do CRLV (F01). */
export abstract class FichaVeiculoRepositorio {
  abstract listarBase(filtros: FiltrosGestao, escopo: Escopo): Promise<VeiculoBase[]>;
  abstract base(id: string): Promise<VeiculoBase | null>;
  abstract vinculos(veiculoIds: string[]): Promise<VinculoLinha[]>;
  /** Hodômetro dos abastecimentos aprovados e dos registros de km não recusados. */
  abstract leituras(veiculoIds: string[], desde: Date): Promise<LeituraVeiculo[]>;
  /** Menor km previsto das revisões programadas não realizadas, por veículo. */
  abstract kmProgramados(
    veiculoIds: string[],
  ): Promise<{ veiculoId: string; kmPrevisto: number }[]>;
  abstract intervalos(): Promise<IntervaloRevisao[]>;
  /** CRLV mais recente de cada veículo. */
  abstract crlvs(veiculoIds: string[]): Promise<DocumentoCrlv[]>;
  abstract abastecimentos(veiculoId: string, desde: Date): Promise<AbastecimentoFicha[]>;
  abstract condutoresFicha(veiculoId: string, desde: Date): Promise<CondutorFichaLinha[]>;
  abstract pessoas(ids: string[]): Promise<{ id: string; ativo: boolean }[]>;
  /** Troca o conjunto e o espelho `veiculos.condutor_id` numa transação. Devolve os ids de antes. */
  abstract substituirCondutores(
    veiculoId: string,
    condutorIds: string[],
    principalId: string | null,
    ator: string,
    agora: Date,
  ): Promise<string[]>;
  abstract eventos(veiculoId: string, limite: number): Promise<EventoBruto[]>;
  abstract salvarCrlv(crlv: NovoCrlv): Promise<DocumentoCrlv>;
  /** Liga ou desliga `veiculos.crlv_disponivel`; devolve o CRLV atual do veículo. */
  abstract liberarCrlv(veiculoId: string, liberado: boolean, agora: Date): Promise<DocumentoCrlv>;
  abstract salvarIntervalo(
    entrada: IntervaloRevisaoEntrada,
    ator: string,
    agora: Date,
  ): Promise<IntervaloRevisao>;
}

// CRLV = documento `crlv` mais recente do veículo (arquivo e validade) + a liberação, que mora em
// `veiculos.crlv_disponivel` (o /cadastro da #44 liga e desliga a mesma coluna).
const colunasCrlv = {
  id: documentos.id,
  veiculoId: documentos.veiculoId,
  placa: veiculos.placa,
  vencimento: documentos.vencimento,
  exercicio: documentos.descricao,
  url: documentos.url,
  sha256: documentos.sha256,
  mimetype: documentos.mimetype,
  enviadoEm: documentos.enviadoEm,
  liberadoCondutor: veiculos.crlvDisponivel,
};

type LinhaCrlv = { [K in keyof typeof colunasCrlv]: (typeof colunasCrlv)[K]['_']['data'] | null };

export function paraCrlv(l: LinhaCrlv): DocumentoCrlv {
  return {
    id: l.id!,
    veiculoId: l.veiculoId!,
    placa: l.placa ?? '',
    vencimento: l.vencimento,
    exercicio: l.exercicio,
    url: l.url,
    sha256: l.sha256,
    mimetype: l.mimetype,
    enviadoEm: l.enviadoEm,
    liberadoCondutor: l.liberadoCondutor ?? false,
  };
}

/** Restrição C4 (escopo da sessão) em SQL; campo ausente = sem restrição. */
export function filtroEscopo(escopo: Escopo): SQL | undefined {
  return and(
    escopo.empresaIds ? inArray(veiculos.empresaId, escopo.empresaIds) : undefined,
    escopo.filialIds ? inArray(veiculos.filialId, escopo.filialIds) : undefined,
    escopo.departamentoIds ? inArray(veiculos.departamentoId, escopo.departamentoIds) : undefined,
  );
}

@Injectable()
export class FichaVeiculoRepositorioDrizzle extends FichaVeiculoRepositorio {
  constructor(@Inject(DB) private readonly db: Db) {
    super();
  }

  private consultaBase(onde?: SQL) {
    const contratoVigente = sql<ContratoTipo | null>`(
      select ${contratos.tipo} from ${contratos}
      where ${contratos.veiculoId} = ${veiculos.id}
      order by ${contratos.inicio} desc limit 1)`;
    return this.db
      .select({
        id: veiculos.id,
        placa: veiculos.placa,
        marca: veiculos.marca,
        modelo: veiculos.modelo,
        ano: veiculos.ano,
        situacao: veiculos.situacao,
        combustivel: veiculos.combustivel,
        capacidadeTanqueL: sql<
          number | null
        >`coalesce(${veiculos.capacidadeTanqueL}, ${tanquesModelo.capacidadeL})::float8`,
        kmAtual: veiculos.kmAtual,
        empresaId: veiculos.empresaId,
        filialId: veiculos.filialId,
        filialNome: filiais.nome,
        departamentoId: veiculos.departamentoId,
        departamentoNome: departamentos.nome,
        vinculo: veiculos.vinculoPrime,
        contrato: contratoVigente,
        cartaoStatus: veiculos.cartaoStatus,
        cartaoMotivo: veiculos.cartaoMotivo,
        primeAtualizadoEm: veiculos.primeAtualizadoEm,
      })
      .from(veiculos)
      .innerJoin(filiais, eq(filiais.id, veiculos.filialId))
      .leftJoin(departamentos, eq(departamentos.id, veiculos.departamentoId))
      .leftJoin(
        tanquesModelo,
        and(eq(tanquesModelo.marca, veiculos.marca), eq(tanquesModelo.modelo, veiculos.modelo)),
      )
      .where(onde);
  }

  async listarBase(f: FiltrosGestao, escopo: Escopo) {
    const busca = f.busca && `%${f.busca}%`;
    return this.consultaBase(
      and(
        filtroEscopo(escopo),
        f.empresaId ? eq(veiculos.empresaId, f.empresaId) : undefined,
        f.filialId ? eq(veiculos.filialId, f.filialId) : undefined,
        f.departamentoId ? eq(veiculos.departamentoId, f.departamentoId) : undefined,
        f.situacao ? eq(veiculos.situacao, f.situacao) : undefined,
        busca
          ? or(
              ilike(veiculos.placa, `%${f.busca!.replace(/[\s-]/g, '')}%`),
              ilike(veiculos.marca, busca),
              ilike(veiculos.modelo, busca),
            )
          : undefined,
      ),
    ).orderBy(asc(veiculos.placa));
  }

  async base(id: string) {
    const [linha] = await this.consultaBase(eq(veiculos.id, id));
    return linha ?? null;
  }

  async vinculos(ids: string[]) {
    if (ids.length === 0) return [];
    return this.db
      .select({
        veiculoId: veiculoCondutores.veiculoId,
        pessoaId: veiculoCondutores.condutorId,
        nome: condutores.nome,
        principal: veiculoCondutores.principal,
      })
      .from(veiculoCondutores)
      .innerJoin(condutores, eq(condutores.id, veiculoCondutores.condutorId))
      .where(inArray(veiculoCondutores.veiculoId, ids))
      .orderBy(desc(veiculoCondutores.principal), asc(condutores.nome));
  }

  async leituras(ids: string[], desde: Date) {
    if (ids.length === 0) return [];
    const [doPrime, doRegistro] = await Promise.all([
      this.db
        .select({
          veiculoId: abastecimentos.veiculoId,
          em: abastecimentos.ocorridoEm,
          km: abastecimentos.km,
        })
        .from(abastecimentos)
        .where(
          and(
            inArray(abastecimentos.veiculoId, ids),
            gte(abastecimentos.ocorridoEm, desde),
            eq(abastecimentos.status, 'aprovado'),
            isNotNull(abastecimentos.km),
          ),
        ),
      this.db
        .select({
          veiculoId: registrosKm.veiculoId,
          em: registrosKm.registradoEm,
          km: registrosKm.km,
        })
        .from(registrosKm)
        .where(
          and(
            inArray(registrosKm.veiculoId, ids),
            gte(registrosKm.registradoEm, desde),
            ne(registrosKm.revisao, 'recusado'),
          ),
        ),
    ]);
    return [...doPrime, ...doRegistro].filter((l): l is LeituraVeiculo => l.km !== null);
  }

  async kmProgramados(ids: string[]) {
    if (ids.length === 0) return [];
    const linhas = await this.db
      .select({
        veiculoId: revisoesProgramadas.veiculoId,
        kmPrevisto: sql<number>`min(${revisoesProgramadas.kmPrevisto})::int`,
      })
      .from(revisoesProgramadas)
      .where(
        and(
          inArray(revisoesProgramadas.veiculoId, ids),
          eq(revisoesProgramadas.realizada, false),
          isNotNull(revisoesProgramadas.kmPrevisto),
        ),
      )
      .groupBy(revisoesProgramadas.veiculoId);
    return linhas;
  }

  intervalos() {
    return this.db
      .select({
        id: intervalosRevisao.id,
        marca: intervalosRevisao.marca,
        modelo: intervalosRevisao.modelo,
        intervaloKm: intervalosRevisao.intervaloKm,
        atualizadoPor: intervalosRevisao.atualizadoPor,
        atualizadoEm: intervalosRevisao.atualizadoEm,
      })
      .from(intervalosRevisao)
      .orderBy(asc(intervalosRevisao.marca), asc(intervalosRevisao.modelo));
  }

  async crlvs(ids: string[]) {
    if (ids.length === 0) return [];
    const linhas = await this.db
      .selectDistinctOn([documentos.veiculoId], colunasCrlv)
      .from(documentos)
      .innerJoin(veiculos, eq(veiculos.id, documentos.veiculoId))
      .where(and(inArray(documentos.veiculoId, ids), eq(documentos.tipo, 'crlv')))
      .orderBy(documentos.veiculoId, desc(documentos.atualizadoEm));
    return linhas.map(paraCrlv);
  }

  abastecimentos(veiculoId: string, desde: Date) {
    return this.db
      .select({
        ocorridoEm: abastecimentos.ocorridoEm,
        litros: abastecimentos.litros,
        valor: abastecimentos.valor,
        km: abastecimentos.km,
        status: abastecimentos.status,
      })
      .from(abastecimentos)
      .where(and(eq(abastecimentos.veiculoId, veiculoId), gte(abastecimentos.ocorridoEm, desde)))
      .orderBy(asc(abastecimentos.ocorridoEm));
  }

  async condutoresFicha(veiculoId: string, desde: Date) {
    const linhas = await this.db
      .select({
        pessoaId: condutores.id,
        nome: condutores.nome,
        principal: veiculoCondutores.principal,
        cargo: condutores.cargo,
        departamento: subunidades.nome,
        cnhValidade: condutores.cnhValidade,
        checklists90d: sql<number>`(
          select count(*)::int from checklists ch
          where ch.veiculo_id = ${veiculoId} and ch.condutor_id = "condutores"."id"
            and ch.prazo_situacao <> 'recusado'
            and ch.realizado_em >= ${desde.toISOString()}::timestamptz)`,
        abastecimentos90d: sql<number>`(
          select count(*)::int from abastecimentos ab
          where ab.veiculo_id = ${veiculoId} and ab.condutor_id = "condutores"."id"
            and ab.ocorrido_em >= ${desde.toISOString()}::timestamptz)`,
      })
      .from(veiculoCondutores)
      .innerJoin(condutores, eq(condutores.id, veiculoCondutores.condutorId))
      .leftJoin(subunidades, eq(subunidades.id, condutores.subunidadeId))
      .where(eq(veiculoCondutores.veiculoId, veiculoId))
      .orderBy(desc(veiculoCondutores.principal), asc(condutores.nome));
    const ids = linhas.map((l) => l.pessoaId);
    const telefones = ids.length
      ? await this.db
          .select({ condutorId: telefonesPessoa.condutorId, telefone: telefonesPessoa.telefone })
          .from(telefonesPessoa)
          .where(inArray(telefonesPessoa.condutorId, ids))
          .orderBy(desc(telefonesPessoa.principal), asc(telefonesPessoa.telefone))
      : [];
    return linhas.map((l) => ({
      ...l,
      telefones: telefones.filter((t) => t.condutorId === l.pessoaId).map((t) => t.telefone),
    }));
  }

  async pessoas(ids: string[]) {
    if (ids.length === 0) return [];
    return this.db
      .select({ id: condutores.id, ativo: condutores.ativo })
      .from(condutores)
      .where(inArray(condutores.id, ids));
  }

  substituirCondutores(
    veiculoId: string,
    ids: string[],
    principalId: string | null,
    ator: string,
    agora: Date,
  ) {
    return this.db.transaction(async (tx) => {
      const antes = await tx
        .select({ id: veiculoCondutores.condutorId })
        .from(veiculoCondutores)
        .where(eq(veiculoCondutores.veiculoId, veiculoId))
        .for('update');
      await tx
        .delete(veiculoCondutores)
        .where(
          and(
            eq(veiculoCondutores.veiculoId, veiculoId),
            ids.length ? notInArray(veiculoCondutores.condutorId, ids) : undefined,
          ),
        );
      // tira o principal antes de inserir/trocar (índice único parcial)
      await tx
        .update(veiculoCondutores)
        .set({ principal: false })
        .where(eq(veiculoCondutores.veiculoId, veiculoId));
      if (ids.length) {
        await tx
          .insert(veiculoCondutores)
          .values(
            ids.map((condutorId) => ({
              veiculoId,
              condutorId,
              vinculadoPor: ator,
              vinculadoEm: agora,
            })),
          )
          .onConflictDoNothing();
      }
      if (principalId) {
        await tx
          .update(veiculoCondutores)
          .set({ principal: true })
          .where(
            and(
              eq(veiculoCondutores.veiculoId, veiculoId),
              eq(veiculoCondutores.condutorId, principalId),
            ),
          );
      }
      await tx
        .update(veiculos)
        .set({ condutorId: principalId, atualizadoEm: agora })
        .where(eq(veiculos.id, veiculoId));
      return antes.map((a) => a.id);
    });
  }

  async eventos(veiculoId: string, limite: number): Promise<EventoBruto[]> {
    const [lista, abast, cham, audit] = await Promise.all([
      this.db
        .select({
          em: checklists.realizadoEm,
          nome: condutores.nome,
          prazoSituacao: checklists.prazoSituacao,
          revisao: checklists.revisao,
        })
        .from(checklists)
        .leftJoin(condutores, eq(condutores.id, checklists.condutorId))
        .where(eq(checklists.veiculoId, veiculoId))
        .orderBy(desc(checklists.realizadoEm))
        .limit(limite),
      this.db
        .select({
          em: abastecimentos.ocorridoEm,
          litros: abastecimentos.litros,
          posto: abastecimentos.posto,
          valor: abastecimentos.valor,
          status: abastecimentos.status,
          motivoRecusa: abastecimentos.motivoRecusa,
        })
        .from(abastecimentos)
        .where(eq(abastecimentos.veiculoId, veiculoId))
        .orderBy(desc(abastecimentos.ocorridoEm))
        .limit(limite),
      this.db
        .select({ em: chamados.abertoEm, id: chamados.id, categoria: chamados.categoria })
        .from(chamados)
        .where(eq(chamados.veiculoId, veiculoId))
        .orderBy(desc(chamados.abertoEm))
        .limit(limite),
      this.db
        .select({ em: auditLog.ocorridoEm, acao: auditLog.acao, ator: usuarios.nome })
        .from(auditLog)
        .leftJoin(usuarios, eq(usuarios.logtoId, auditLog.atorId))
        .where(and(eq(auditLog.entidade, 'veiculo'), eq(auditLog.entidadeId, veiculoId)))
        .orderBy(desc(auditLog.ocorridoEm))
        .limit(limite),
    ]);
    return [
      ...lista.map((e) => ({ tipo: 'checklist' as const, ...e })),
      ...abast.map((e) => ({ tipo: 'abastecimento' as const, ...e })),
      ...cham.map((e) => ({ tipo: 'chamado' as const, ...e })),
      ...audit.map((e) => ({ tipo: 'auditoria' as const, ...e })),
    ];
  }

  async salvarCrlv(c: NovoCrlv) {
    const valores = {
      vencimento: c.vencimento,
      descricao: c.exercicio,
      url: c.url,
      sha256: c.sha256,
      mimetype: c.mimetype,
      enviadoEm: c.enviadoEm,
      atualizadoEm: c.enviadoEm,
    };
    await this.db.transaction(async (tx) => {
      await tx
        .insert(documentos)
        .values({ id: c.id, veiculoId: c.veiculoId, tipo: 'crlv', ...valores })
        .onConflictDoUpdate({ target: documentos.id, set: valores });
      await tx
        .update(veiculos)
        .set({ crlvDisponivel: c.liberadoCondutor, atualizadoEm: c.enviadoEm })
        .where(eq(veiculos.id, c.veiculoId));
    });
    const [salvo] = await this.crlvs([c.veiculoId]);
    return salvo!;
  }

  async liberarCrlv(veiculoId: string, liberado: boolean, agora: Date) {
    await this.db
      .update(veiculos)
      .set({ crlvDisponivel: liberado, atualizadoEm: agora })
      .where(eq(veiculos.id, veiculoId));
    const [crlv] = await this.crlvs([veiculoId]);
    return crlv!;
  }

  async salvarIntervalo(e: IntervaloRevisaoEntrada, ator: string, agora: Date) {
    const [linha] = await this.db
      .insert(intervalosRevisao)
      .values({ ...e, atualizadoPor: ator, criadoEm: agora, atualizadoEm: agora })
      .onConflictDoUpdate({
        target: [intervalosRevisao.marca, intervalosRevisao.modelo],
        set: { intervaloKm: e.intervaloKm, atualizadoPor: ator, atualizadoEm: agora },
      })
      .returning({
        id: intervalosRevisao.id,
        marca: intervalosRevisao.marca,
        modelo: intervalosRevisao.modelo,
        intervaloKm: intervalosRevisao.intervaloKm,
        atualizadoPor: intervalosRevisao.atualizadoPor,
        atualizadoEm: intervalosRevisao.atualizadoEm,
      });
    return linha!;
  }
}
