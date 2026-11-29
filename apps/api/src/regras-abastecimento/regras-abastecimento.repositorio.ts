import type { Restricao } from '@frota/auth';
import { normalizarPlaca } from '@frota/domain';
import { regrasAbastecimento, tanquesModelo, veiculos, type Db } from '@frota/db';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, getTableColumns, ilike, ne, or, sql } from 'drizzle-orm';
import { condicaoDeArea } from '../comum/escopo-sql';
import { DB } from '../core/tokens';
import type {
  AtualizarRegra,
  AtualizarTanque,
  CriarRegra,
  CriarTanque,
  FiltrosRegras,
  FiltrosTanques,
  FiltrosTanquesVeiculos,
  ListaTanquesVeiculos,
  RegraResposta,
  TanqueResposta,
  TanqueVeiculo,
} from './regras-abastecimento.schema';

export abstract class RegrasAbastecimentoRepositorio {
  abstract listar(filtros: FiltrosRegras): Promise<RegraResposta[]>;
  abstract porId(id: string): Promise<RegraResposta | null>;
  abstract criar(dados: CriarRegra, atorId: string, agora: Date): Promise<RegraResposta>;
  /** Grava e sobe a versão. */
  abstract atualizar(
    id: string,
    dados: AtualizarRegra,
    atorId: string,
    agora: Date,
  ): Promise<RegraResposta | null>;
  abstract veiculo(id: string): Promise<{ id: string; filialId: string } | null>;
  abstract tanques(filtros: FiltrosTanques): Promise<TanqueResposta[]>;
  abstract tanquePorId(id: string): Promise<TanqueResposta | null>;
  abstract criarTanque(dados: CriarTanque, agora: Date): Promise<TanqueResposta>;
  abstract atualizarTanque(
    id: string,
    dados: AtualizarTanque,
    agora: Date,
  ): Promise<TanqueResposta | null>;
  abstract removerTanque(id: string): Promise<boolean>;
  /** Veículos não inativos da área, com a capacidade própria e a do modelo. */
  abstract tanquesVeiculos(
    filtros: FiltrosTanquesVeiculos,
    area: Restricao,
  ): Promise<ListaTanquesVeiculos>;
  abstract tanqueVeiculo(veiculoId: string): Promise<TanqueVeiculo | null>;
  /** null = volta a usar a capacidade do modelo. */
  abstract definirTanqueVeiculo(
    veiculoId: string,
    capacidadeL: number | null,
    agora: Date,
  ): Promise<TanqueVeiculo | null>;
}

type LinhaRegra = typeof regrasAbastecimento.$inferSelect & { atualizadoPorNome: string | null };

/** Postgres devolve `time` como HH:MM:SS; a API fala HH:MM. */
export function paraRegra(r: LinhaRegra): RegraResposta {
  return { ...r, horaInicio: r.horaInicio.slice(0, 5), horaFim: r.horaFim.slice(0, 5) };
}

/** Capacidade que vale: a do veículo, senão a do modelo. */
export function capacidadeEfetiva(veiculo: number | null, modelo: number | null): number | null {
  return veiculo ?? modelo ?? null;
}

@Injectable()
export class RegrasAbastecimentoRepositorioDrizzle extends RegrasAbastecimentoRepositorio {
  constructor(@Inject(DB) private readonly db: Db) {
    super();
  }

  private consultaRegras() {
    return this.db
      .select({
        ...getTableColumns(regrasAbastecimento),
        // nomes por extenso: sem join o Drizzle não qualifica as colunas
        atualizadoPorNome: sql<
          string | null
        >`(select "u"."nome" from "usuarios" as "u" where "u"."logto_id" = "regras_abastecimento"."atualizado_por" limit 1)`,
      })
      .from(regrasAbastecimento);
  }

  async listar(f: FiltrosRegras) {
    const linhas = await this.consultaRegras()
      .where(
        and(
          f.escopo ? eq(regrasAbastecimento.escopo, f.escopo) : undefined,
          f.filialId ? eq(regrasAbastecimento.filialId, f.filialId) : undefined,
          f.veiculoId ? eq(regrasAbastecimento.veiculoId, f.veiculoId) : undefined,
          f.ativo !== undefined ? eq(regrasAbastecimento.ativo, f.ativo) : undefined,
        ),
      )
      .orderBy(asc(regrasAbastecimento.escopo), desc(regrasAbastecimento.versao));
    return linhas.map(paraRegra);
  }

  async porId(id: string) {
    const [r] = await this.consultaRegras().where(eq(regrasAbastecimento.id, id));
    return r ? paraRegra(r) : null;
  }

  async criar(dados: CriarRegra, atorId: string, agora: Date) {
    const [r] = await this.db
      .insert(regrasAbastecimento)
      .values({ ...dados, atualizadoPor: atorId, criadoEm: agora, atualizadoEm: agora })
      .returning({ id: regrasAbastecimento.id });
    return (await this.porId(r!.id))!;
  }

  async atualizar(id: string, dados: AtualizarRegra, atorId: string, agora: Date) {
    const [r] = await this.db
      .update(regrasAbastecimento)
      .set({
        ...dados,
        versao: sql`${regrasAbastecimento.versao} + 1`,
        atualizadoPor: atorId,
        atualizadoEm: agora,
      })
      .where(eq(regrasAbastecimento.id, id))
      .returning({ id: regrasAbastecimento.id });
    return r ? this.porId(id) : null;
  }

  async veiculo(id: string) {
    const [v] = await this.db
      .select({ id: veiculos.id, filialId: veiculos.filialId })
      .from(veiculos)
      .where(eq(veiculos.id, id));
    return v ?? null;
  }

  private consultaTanques() {
    return this.db
      .select({
        id: tanquesModelo.id,
        marca: tanquesModelo.marca,
        modelo: tanquesModelo.modelo,
        capacidadeL: tanquesModelo.capacidadeL,
        // nomes por extenso: sem join o Drizzle não qualifica as colunas
        veiculos: sql<number>`(select cast(count(*) as int) from "veiculos" as "v" where "v"."marca" = "tanques_modelo"."marca" and "v"."modelo" = "tanques_modelo"."modelo")`,
        simulado: tanquesModelo.simulado,
        criadoEm: tanquesModelo.criadoEm,
        atualizadoEm: tanquesModelo.atualizadoEm,
      })
      .from(tanquesModelo);
  }

  tanques(f: FiltrosTanques) {
    const busca = f.busca && `%${f.busca}%`;
    return this.consultaTanques()
      .where(
        busca
          ? or(ilike(tanquesModelo.marca, busca), ilike(tanquesModelo.modelo, busca))
          : undefined,
      )
      .orderBy(asc(tanquesModelo.marca), asc(tanquesModelo.modelo));
  }

  async tanquePorId(id: string) {
    const [t] = await this.consultaTanques().where(eq(tanquesModelo.id, id));
    return t ?? null;
  }

  async criarTanque(dados: CriarTanque, agora: Date) {
    const [t] = await this.db
      .insert(tanquesModelo)
      .values({ ...dados, criadoEm: agora, atualizadoEm: agora })
      .returning({ id: tanquesModelo.id });
    return (await this.tanquePorId(t!.id))!;
  }

  async atualizarTanque(id: string, dados: AtualizarTanque, agora: Date) {
    const [t] = await this.db
      .update(tanquesModelo)
      .set({ ...dados, atualizadoEm: agora })
      .where(eq(tanquesModelo.id, id))
      .returning({ id: tanquesModelo.id });
    return t ? this.tanquePorId(id) : null;
  }

  async removerTanque(id: string) {
    const r = await this.db
      .delete(tanquesModelo)
      .where(eq(tanquesModelo.id, id))
      .returning({ id: tanquesModelo.id });
    return r.length > 0;
  }

  // --- tanque por veículo --------------------------------------------------------------

  private consultaTanquesVeiculos() {
    return this.db
      .select({
        veiculoId: veiculos.id,
        placa: veiculos.placa,
        marca: veiculos.marca,
        modelo: veiculos.modelo,
        capacidadeVeiculoL: veiculos.capacidadeTanqueL,
        capacidadeModeloL: tanquesModelo.capacidadeL,
      })
      .from(veiculos)
      .leftJoin(
        tanquesModelo,
        and(eq(tanquesModelo.marca, veiculos.marca), eq(tanquesModelo.modelo, veiculos.modelo)),
      );
  }

  private static paraTanqueVeiculo(l: Omit<TanqueVeiculo, 'capacidadeEfetivaL'>): TanqueVeiculo {
    return {
      ...l,
      capacidadeEfetivaL: capacidadeEfetiva(l.capacidadeVeiculoL, l.capacidadeModeloL),
    };
  }

  async tanquesVeiculos(f: FiltrosTanquesVeiculos, area: Restricao) {
    const texto = f.busca && `%${f.busca}%`;
    const placa = f.busca && `%${normalizarPlaca(f.busca)}%`;
    const onde = and(
      ne(veiculos.situacao, 'inativo'),
      condicaoDeArea(area, {
        empresaId: veiculos.empresaId,
        filialId: veiculos.filialId,
        departamentoId: veiculos.departamentoId,
      }),
      texto && placa
        ? or(
            ilike(veiculos.placa, placa),
            ilike(veiculos.marca, texto),
            ilike(veiculos.modelo, texto),
          )
        : undefined,
    );
    const [linhas, [contagem]] = await Promise.all([
      this.consultaTanquesVeiculos()
        .where(onde)
        .orderBy(asc(veiculos.placa))
        .limit(f.porPagina)
        .offset((f.pagina - 1) * f.porPagina),
      this.db
        .select({ total: sql<number>`cast(count(*) as int)` })
        .from(veiculos)
        .where(onde),
    ]);
    return {
      itens: linhas.map(RegrasAbastecimentoRepositorioDrizzle.paraTanqueVeiculo),
      total: contagem?.total ?? 0,
    };
  }

  async tanqueVeiculo(veiculoId: string) {
    const [l] = await this.consultaTanquesVeiculos().where(eq(veiculos.id, veiculoId));
    return l ? RegrasAbastecimentoRepositorioDrizzle.paraTanqueVeiculo(l) : null;
  }

  async definirTanqueVeiculo(veiculoId: string, capacidadeL: number | null, agora: Date) {
    const r = await this.db
      .update(veiculos)
      .set({ capacidadeTanqueL: capacidadeL, atualizadoEm: agora })
      .where(eq(veiculos.id, veiculoId))
      .returning({ id: veiculos.id });
    return r.length ? this.tanqueVeiculo(veiculoId) : null;
  }
}
