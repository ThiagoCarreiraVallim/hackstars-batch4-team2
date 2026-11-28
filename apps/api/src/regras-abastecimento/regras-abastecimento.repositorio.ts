import { regrasAbastecimento, tanquesModelo, veiculos, type Db } from '@frota/db';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, ilike, or, sql } from 'drizzle-orm';
import { DB } from '../core/tokens';
import type {
  AtualizarRegra,
  AtualizarTanque,
  CriarRegra,
  CriarTanque,
  FiltrosRegras,
  FiltrosTanques,
  RegraResposta,
  TanqueResposta,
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
}

/** Postgres devolve `time` como HH:MM:SS; a API fala HH:MM. */
export function paraRegra(r: typeof regrasAbastecimento.$inferSelect): RegraResposta {
  return { ...r, horaInicio: r.horaInicio.slice(0, 5), horaFim: r.horaFim.slice(0, 5) };
}

@Injectable()
export class RegrasAbastecimentoRepositorioDrizzle extends RegrasAbastecimentoRepositorio {
  constructor(@Inject(DB) private readonly db: Db) {
    super();
  }

  async listar(f: FiltrosRegras) {
    const linhas = await this.db
      .select()
      .from(regrasAbastecimento)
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
    const [r] = await this.db
      .select()
      .from(regrasAbastecimento)
      .where(eq(regrasAbastecimento.id, id));
    return r ? paraRegra(r) : null;
  }

  async criar(dados: CriarRegra, atorId: string, agora: Date) {
    const [r] = await this.db
      .insert(regrasAbastecimento)
      .values({ ...dados, atualizadoPor: atorId, criadoEm: agora, atualizadoEm: agora })
      .returning();
    return paraRegra(r!);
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
      .returning();
    return r ? paraRegra(r) : null;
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
}
