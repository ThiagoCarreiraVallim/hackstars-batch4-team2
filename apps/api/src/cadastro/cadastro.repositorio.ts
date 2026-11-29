// Dados do /cadastro (#44): pessoas (`condutores` + `telefones_pessoa` + conta em `usuarios`)
// e veículos com o contrato vigente. O service depende da classe abstrata; nos testes entra o
// falso de `src/__fixtures__/cadastro.ts`.
import {
  auditLog,
  condutores,
  contratos,
  documentos,
  filiais,
  subunidades,
  telefonesPessoa,
  usuarios,
  veiculos,
  type Db,
} from '@frota/db';
import type { Combustivel, ContratoTipo, Papel, VeiculoSituacao, VeiculoTipo } from '@frota/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, ilike, inArray, ne, notInArray, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { dataIso } from '../comum/consulta';
import { DB } from '../core/tokens';

export interface PessoaCadastro {
  id: string;
  nome: string;
  cargo: string | null;
  papel: Papel;
  filialId: string;
  filial: string;
  setorId: string | null;
  setor: string | null;
  ativo: boolean;
  cnhValidade: Date | null;
  /** E.164, o principal primeiro. */
  telefones: string[];
  usuarioId: string | null;
  logtoId: string | null;
}

export interface VeiculoCadastro {
  id: string;
  placa: string;
  marca: string;
  modelo: string;
  tipo: VeiculoTipo | null;
  combustivel: Combustivel | null;
  capacidadeTanqueL: number | null;
  filialId: string;
  filial: string;
  setorId: string | null;
  setor: string | null;
  /** Contrato vigente (o mais recente); null = sem contrato. */
  contrato: ContratoTipo | null;
  /** Vínculo do Prime, para quem não tem contrato. */
  vinculoPrime: 'proprio' | 'locado' | 'emprestado' | null;
  kmAtual: number;
  condutorId: string | null;
  condutor: string | null;
  cotaLitrosMes: number | null;
  crlvDisponivel: boolean;
  crlvValidade: Date | null;
  situacao: VeiculoSituacao;
}

export interface ResumoBase {
  total: number;
  ativos: number;
  ativosSemCelular: number;
  ativosCnhVencida: number;
  unidades: number;
  atualizadoEm: Date | null;
}

export interface ContagemPendencias {
  semCelular: number;
  cnhVencida: number;
  comPendencia: number;
}

export interface FiltroPessoas {
  filialIds?: string[];
  busca?: string;
  pendencia?: 'sem_celular' | 'cnh_vencida';
  limite: number;
  offset: number;
}

export interface FiltroVeiculos {
  filialIds?: string[];
  busca?: string;
  limite: number;
  offset: number;
}

export interface DonoTelefone {
  telefone: string;
  pessoaId: string;
  nome: string;
}

/** Dados já validados de uma pessoa (insert ou correção). */
export interface DadosPessoa {
  nome: string;
  cargo: string | null;
  papel: Papel;
  filialId: string;
  setorId: string | null;
  telefones: string[];
  cnhValidade: Date | null;
}

export interface NovaPessoa extends DadosPessoa {
  cotaLitrosMes: number | null;
  veiculoId: string | null;
}

export interface DadosVeiculo {
  placa: string;
  marca: string;
  modelo: string;
  tipo: VeiculoTipo | null;
  combustivel: Combustivel;
  capacidadeTanqueL: number;
  filialId: string;
  setorId: string | null;
  contrato: ContratoTipo;
  kmAtual: number;
  crlvDisponivel: boolean;
  crlvValidade: Date | null;
}

export interface NovoVeiculo extends DadosVeiculo {
  condutorId: string | null;
  cotaLitrosMes: number | null;
}

export interface EventoRegistro {
  ocorridoEm: Date;
  acao: string;
  entidade: string;
  ator: string | null;
  pessoa: string | null;
  placa: string | null;
  dados: unknown;
}

/** Ações que entram no "Registro de acessos e mudanças". */
export const ACOES_REGISTRO = [
  'pessoa.cadastrada',
  'veiculo.cadastrado',
  'cadastro.corrigido',
  'acesso.criado',
  'acesso.senha_resetada',
  'veiculo.crlv_baixado',
] as const;

export abstract class CadastroRepositorio {
  abstract resumo(filialIds: string[] | undefined, agora: Date): Promise<ResumoBase>;
  abstract listarPessoas(
    f: FiltroPessoas,
    agora: Date,
  ): Promise<{ itens: PessoaCadastro[]; total: number }>;
  abstract contarPendencias(
    filialIds: string[] | undefined,
    agora: Date,
  ): Promise<ContagemPendencias>;
  abstract pessoa(id: string): Promise<PessoaCadastro | null>;
  /** Quem já tem um destes telefones (E.164), fora `excetoPessoaId`. */
  abstract donosDosTelefones(telefones: string[], excetoPessoaId?: string): Promise<DonoTelefone[]>;
  abstract criarPessoa(d: NovaPessoa, agora: Date): Promise<string>;
  abstract corrigirPessoa(id: string, d: Partial<DadosPessoa>, agora: Date): Promise<void>;
  abstract listarVeiculos(f: FiltroVeiculos): Promise<{ itens: VeiculoCadastro[]; total: number }>;
  abstract veiculo(id: string): Promise<VeiculoCadastro | null>;
  /** Id do veículo com uma destas placas (normalizadas), fora `excetoId`. */
  abstract veiculoComPlaca(placas: string[], excetoId?: string): Promise<string | null>;
  abstract criarVeiculo(d: NovoVeiculo, agora: Date): Promise<string>;
  abstract corrigirVeiculo(id: string, d: Partial<DadosVeiculo>, agora: Date): Promise<void>;
  abstract registro(limite: number): Promise<EventoRegistro[]>;
}

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

const temTelefone = sql`exists (select 1 from telefones_pessoa tp where tp.condutor_id = "condutores"."id")`;

function semCelularSql() {
  return and(
    eq(condutores.ativo, true),
    eq(condutores.papel, 'condutor'),
    sql`not ${temTelefone}`,
  )!;
}

function cnhVencidaSql(agora: Date) {
  return sql`${condutores.cnhValidade} < ${dataIso(agora)}::date`;
}

@Injectable()
export class CadastroRepositorioDrizzle extends CadastroRepositorio {
  constructor(@Inject(DB) private readonly db: Db) {
    super();
  }

  async resumo(filialIds: string[] | undefined, agora: Date): Promise<ResumoBase> {
    const [r] = await this.db
      .select({
        total: count(),
        ativos: sql<number>`count(*) filter (where ${condutores.ativo})::int`,
        semCelular: sql<number>`count(*) filter (where ${semCelularSql()})::int`,
        cnhVencida: sql<number>`count(*) filter (where ${condutores.ativo} and ${cnhVencidaSql(agora)})::int`,
        unidades: sql<number>`count(distinct ${condutores.filialId})::int`,
        atualizadoEm: sql<Date | null>`max(${condutores.atualizadoEm})`,
      })
      .from(condutores)
      .where(
        and(
          eq(condutores.origemDado, 'prime_anonimizado'),
          filialIds ? inArray(condutores.filialId, filialIds) : undefined,
        ),
      );
    return {
      total: r?.total ?? 0,
      ativos: r?.ativos ?? 0,
      ativosSemCelular: r?.semCelular ?? 0,
      ativosCnhVencida: r?.cnhVencida ?? 0,
      unidades: r?.unidades ?? 0,
      atualizadoEm: r?.atualizadoEm ? new Date(r.atualizadoEm) : null,
    };
  }

  private basePessoas() {
    return this.db
      .select({
        id: condutores.id,
        nome: condutores.nome,
        cargo: condutores.cargo,
        papel: condutores.papel,
        filialId: condutores.filialId,
        filial: filiais.nome,
        setorId: condutores.subunidadeId,
        setor: subunidades.nome,
        ativo: condutores.ativo,
        cnhValidade: condutores.cnhValidade,
      })
      .from(condutores)
      .innerJoin(filiais, eq(filiais.id, condutores.filialId))
      .leftJoin(subunidades, eq(subunidades.id, condutores.subunidadeId));
  }

  private async completarPessoas(
    linhas: Omit<PessoaCadastro, 'telefones' | 'usuarioId' | 'logtoId'>[],
  ): Promise<PessoaCadastro[]> {
    if (!linhas.length) return [];
    const ids = linhas.map((l) => l.id);
    const [fones, contas] = await Promise.all([
      this.db
        .select({ condutorId: telefonesPessoa.condutorId, telefone: telefonesPessoa.telefone })
        .from(telefonesPessoa)
        .where(inArray(telefonesPessoa.condutorId, ids))
        .orderBy(desc(telefonesPessoa.principal), asc(telefonesPessoa.criadoEm)),
      this.db
        .select({ id: usuarios.id, logtoId: usuarios.logtoId, condutorId: usuarios.condutorId })
        .from(usuarios)
        .where(inArray(usuarios.condutorId, ids))
        .orderBy(desc(usuarios.criadoEm)),
    ]);
    return linhas.map((l) => {
      const conta = contas.find((c) => c.condutorId === l.id);
      return {
        ...l,
        telefones: fones.filter((f) => f.condutorId === l.id).map((f) => f.telefone),
        usuarioId: conta?.id ?? null,
        logtoId: conta?.logtoId ?? null,
      };
    });
  }

  async listarPessoas(f: FiltroPessoas, agora: Date) {
    const busca = f.busca ? `%${f.busca}%` : undefined;
    const onde = and(
      f.filialIds ? inArray(condutores.filialId, f.filialIds) : undefined,
      busca
        ? or(
            ilike(condutores.nome, busca),
            ilike(condutores.cargo, busca),
            ilike(subunidades.nome, busca),
            ilike(filiais.nome, busca),
          )
        : undefined,
      f.pendencia === 'sem_celular' ? semCelularSql() : undefined,
      f.pendencia === 'cnh_vencida' ? cnhVencidaSql(agora) : undefined,
    );
    const [linhas, [total]] = await Promise.all([
      this.basePessoas().where(onde).orderBy(asc(condutores.nome)).limit(f.limite).offset(f.offset),
      this.db
        .select({ n: count() })
        .from(condutores)
        .innerJoin(filiais, eq(filiais.id, condutores.filialId))
        .leftJoin(subunidades, eq(subunidades.id, condutores.subunidadeId))
        .where(onde),
    ]);
    return { itens: await this.completarPessoas(linhas), total: total?.n ?? 0 };
  }

  async contarPendencias(filialIds: string[] | undefined, agora: Date) {
    const [r] = await this.db
      .select({
        semCelular: sql<number>`count(*) filter (where ${semCelularSql()})::int`,
        cnhVencida: sql<number>`count(*) filter (where ${cnhVencidaSql(agora)})::int`,
        comPendencia: sql<number>`count(*) filter (where ${semCelularSql()} or ${cnhVencidaSql(agora)})::int`,
      })
      .from(condutores)
      .where(filialIds ? inArray(condutores.filialId, filialIds) : undefined);
    return {
      semCelular: r?.semCelular ?? 0,
      cnhVencida: r?.cnhVencida ?? 0,
      comPendencia: r?.comPendencia ?? 0,
    };
  }

  async pessoa(id: string) {
    const linhas = await this.basePessoas().where(eq(condutores.id, id));
    return (await this.completarPessoas(linhas))[0] ?? null;
  }

  async donosDosTelefones(telefones: string[], excetoPessoaId?: string) {
    if (!telefones.length) return [];
    return this.db
      .select({
        telefone: telefonesPessoa.telefone,
        pessoaId: condutores.id,
        nome: condutores.nome,
      })
      .from(telefonesPessoa)
      .innerJoin(condutores, eq(condutores.id, telefonesPessoa.condutorId))
      .where(
        and(
          inArray(telefonesPessoa.telefone, telefones),
          excetoPessoaId ? ne(condutores.id, excetoPessoaId) : undefined,
        ),
      );
  }

  /**
   * Troca a lista de telefones: o 1º vira o principal pelo espelho `condutores.telefone` (o
   * trigger da migração 0003 cuida de `telefones_pessoa`); os outros entram como secundários.
   */
  private async gravarTelefones(tx: Tx, pessoaId: string, telefones: string[], simulado: boolean) {
    await tx
      .delete(telefonesPessoa)
      .where(
        and(
          eq(telefonesPessoa.condutorId, pessoaId),
          telefones.length ? notInArray(telefonesPessoa.telefone, telefones) : undefined,
        ),
      );
    await tx
      .update(condutores)
      .set({ telefone: telefones[0]?.replace(/^\+/, '') ?? null })
      .where(eq(condutores.id, pessoaId));
    const principal = telefones[0];
    if (principal) {
      // o trigger só age quando o espelho muda: garante o principal nos dois passos
      await tx
        .update(telefonesPessoa)
        .set({ principal: false })
        .where(
          and(eq(telefonesPessoa.condutorId, pessoaId), ne(telefonesPessoa.telefone, principal)),
        );
      await tx
        .update(telefonesPessoa)
        .set({ principal: true })
        .where(
          and(eq(telefonesPessoa.condutorId, pessoaId), eq(telefonesPessoa.telefone, principal)),
        );
    }
    const outros = telefones.slice(1);
    if (outros.length) {
      await tx
        .insert(telefonesPessoa)
        .values(outros.map((telefone) => ({ condutorId: pessoaId, telefone, simulado })))
        .onConflictDoNothing();
    }
  }

  async criarPessoa(d: NovaPessoa, agora: Date) {
    return this.db.transaction(async (tx) => {
      const [nova] = await tx
        .insert(condutores)
        .values({
          nome: d.nome,
          cargo: d.cargo,
          papel: d.papel,
          filialId: d.filialId,
          subunidadeId: d.setorId,
          cnhValidade: d.cnhValidade,
          cotaLitrosMes: d.cotaLitrosMes,
          criadoEm: agora,
          atualizadoEm: agora,
        })
        .returning({ id: condutores.id });
      const id = nova!.id;
      await this.gravarTelefones(tx, id, d.telefones, false);
      if (d.veiculoId) {
        await tx
          .update(veiculos)
          .set({ condutorId: id, atualizadoEm: agora })
          .where(eq(veiculos.id, d.veiculoId));
      }
      return id;
    });
  }

  async corrigirPessoa(id: string, d: Partial<DadosPessoa>, agora: Date) {
    const { telefones, setorId, ...resto } = d;
    await this.db.transaction(async (tx) => {
      await tx
        .update(condutores)
        .set({
          ...resto,
          ...(setorId !== undefined && { subunidadeId: setorId }),
          atualizadoEm: agora,
        })
        .where(eq(condutores.id, id));
      if (telefones) {
        const [p] = await tx
          .select({ simulado: condutores.simulado })
          .from(condutores)
          .where(eq(condutores.id, id));
        await this.gravarTelefones(tx, id, telefones, p?.simulado ?? false);
      }
    });
  }

  private baseVeiculos() {
    const contratoVigente = sql<ContratoTipo | null>`(
      select c.tipo from contratos c where c.veiculo_id = "veiculos"."id"
      order by c.inicio desc, c.criado_em desc limit 1)`;
    const condutor = alias(condutores, 'condutor_fixo');
    // Validade do CRLV = vencimento do documento `crlv` mais recente (mesma regra da ficha).
    const validadeCrlv = sql<string | null>`(
      select d.vencimento from documentos d where d.veiculo_id = "veiculos"."id" and d.tipo = 'crlv'
      order by d.atualizado_em desc limit 1)`.mapWith((v: string | null) =>
      v === null ? null : new Date(`${v}T00:00:00Z`),
    );
    return this.db
      .select({
        id: veiculos.id,
        placa: veiculos.placa,
        marca: veiculos.marca,
        modelo: veiculos.modelo,
        tipo: veiculos.tipo,
        combustivel: veiculos.combustivel,
        capacidadeTanqueL: veiculos.capacidadeTanqueL,
        filialId: veiculos.filialId,
        filial: filiais.nome,
        setorId: veiculos.centroCustoId,
        setor: subunidades.nome,
        contrato: contratoVigente,
        vinculoPrime: veiculos.vinculoPrime,
        kmAtual: veiculos.kmAtual,
        condutorId: veiculos.condutorId,
        condutor: condutor.nome,
        cotaLitrosMes: veiculos.cotaLitrosMes,
        crlvDisponivel: veiculos.crlvDisponivel,
        crlvValidade: validadeCrlv,
        situacao: veiculos.situacao,
      })
      .from(veiculos)
      .innerJoin(filiais, eq(filiais.id, veiculos.filialId))
      .leftJoin(subunidades, eq(subunidades.id, veiculos.centroCustoId))
      .leftJoin(condutor, eq(condutor.id, veiculos.condutorId));
  }

  async listarVeiculos(f: FiltroVeiculos) {
    const busca = f.busca ? `%${f.busca}%` : undefined;
    const onde = and(
      f.filialIds ? inArray(veiculos.filialId, f.filialIds) : undefined,
      busca
        ? or(
            ilike(veiculos.placa, `%${f.busca!.replace(/[\s-]/g, '')}%`),
            ilike(veiculos.modelo, busca),
            ilike(veiculos.marca, busca),
            ilike(subunidades.nome, busca),
            ilike(filiais.nome, busca),
          )
        : undefined,
    );
    const [itens, [total]] = await Promise.all([
      this.baseVeiculos().where(onde).orderBy(asc(veiculos.placa)).limit(f.limite).offset(f.offset),
      this.db
        .select({ n: count() })
        .from(veiculos)
        .innerJoin(filiais, eq(filiais.id, veiculos.filialId))
        .leftJoin(subunidades, eq(subunidades.id, veiculos.centroCustoId))
        .where(onde),
    ]);
    return { itens, total: total?.n ?? 0 };
  }

  async veiculo(id: string) {
    const [v] = await this.baseVeiculos().where(eq(veiculos.id, id));
    return v ?? null;
  }

  async veiculoComPlaca(placas: string[], excetoId?: string) {
    const [v] = await this.db
      .select({ id: veiculos.id })
      .from(veiculos)
      .where(and(inArray(veiculos.placa, placas), excetoId ? ne(veiculos.id, excetoId) : undefined))
      .limit(1);
    return v?.id ?? null;
  }

  private colunasVeiculo(d: Partial<DadosVeiculo>) {
    const { setorId, contrato: _contrato, crlvValidade: _validade, ...resto } = d;
    return { ...resto, ...(setorId !== undefined && { centroCustoId: setorId }) };
  }

  /**
   * A validade do CRLV mora só em `documentos.vencimento` (documento `crlv` mais recente). Sem
   * documento, cria um pendente de envio (url nula), que a ficha completa com o arquivo.
   */
  private async gravarValidadeCrlv(tx: Tx, veiculoId: string, validade: Date | null, agora: Date) {
    const [atual] = await tx
      .select({ id: documentos.id })
      .from(documentos)
      .where(and(eq(documentos.veiculoId, veiculoId), eq(documentos.tipo, 'crlv')))
      .orderBy(desc(documentos.atualizadoEm))
      .limit(1);
    if (atual) {
      await tx
        .update(documentos)
        .set({ vencimento: validade, atualizadoEm: agora })
        .where(eq(documentos.id, atual.id));
    } else if (validade) {
      await tx.insert(documentos).values({
        veiculoId,
        tipo: 'crlv',
        vencimento: validade,
        criadoEm: agora,
        atualizadoEm: agora,
      });
    }
  }

  async criarVeiculo(d: NovoVeiculo, agora: Date) {
    return this.db.transaction(async (tx) => {
      const [novo] = await tx
        .insert(veiculos)
        .values({
          ...this.colunasVeiculo(d),
          placa: d.placa,
          marca: d.marca,
          modelo: d.modelo,
          filialId: d.filialId,
          condutorId: d.condutorId,
          cotaLitrosMes: d.cotaLitrosMes,
          criadoEm: agora,
          atualizadoEm: agora,
        })
        .returning({ id: veiculos.id });
      await tx.insert(contratos).values({ veiculoId: novo!.id, tipo: d.contrato, inicio: agora });
      if (d.crlvValidade) await this.gravarValidadeCrlv(tx, novo!.id, d.crlvValidade, agora);
      return novo!.id;
    });
  }

  async corrigirVeiculo(id: string, d: Partial<DadosVeiculo>, agora: Date) {
    await this.db.transaction(async (tx) => {
      await tx
        .update(veiculos)
        .set({ ...this.colunasVeiculo(d), atualizadoEm: agora })
        .where(eq(veiculos.id, id));
      if (d.contrato) {
        await tx.insert(contratos).values({ veiculoId: id, tipo: d.contrato, inicio: agora });
      }
      if (d.crlvValidade !== undefined) {
        await this.gravarValidadeCrlv(tx, id, d.crlvValidade, agora);
      }
    });
  }

  async registro(limite: number) {
    const pessoa = sql<string | null>`(
      select c.nome from condutores c where c.id::text = "audit_log"."entidade_id")`;
    const placa = sql<string | null>`(
      select v.placa from veiculos v where v.id::text = "audit_log"."entidade_id")`;
    const ator = sql<string | null>`(
      select u.nome from usuarios u where u.logto_id = "audit_log"."ator_id" limit 1)`;
    const linhas = await this.db
      .select({
        ocorridoEm: auditLog.ocorridoEm,
        acao: auditLog.acao,
        entidade: auditLog.entidade,
        ator,
        pessoa,
        placa,
        dados: auditLog.dados,
      })
      .from(auditLog)
      .where(inArray(auditLog.acao, [...ACOES_REGISTRO]))
      .orderBy(desc(auditLog.ocorridoEm), desc(auditLog.id))
      .limit(limite);
    return linhas;
  }
}
