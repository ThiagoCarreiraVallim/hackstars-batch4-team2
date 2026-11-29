import type { ConfigVisao } from '@frota/domain';
import { visoesSalvas, type Db } from '@frota/db';
import { Inject, Injectable } from '@nestjs/common';
import { and, count, desc, eq, ne, sql } from 'drizzle-orm';
import { DB } from '../core/tokens';
import type { VisaoSalva } from './visoes-salvas.schema';

/** Visões salvas de uma pessoa. Toda operação recebe o dono: nunca se lê a visão de outra. */
export abstract class VisoesSalvasRepositorio {
  /** Mais recente primeiro (atualizado_em). */
  abstract listar(usuarioId: string): Promise<VisaoSalva[]>;
  abstract porId(usuarioId: string, id: string): Promise<VisaoSalva | null>;
  abstract contar(usuarioId: string): Promise<number>;
  /** Já existe outra visão do dono com este nome (sem diferenciar maiúsculas). */
  abstract nomeEmUso(usuarioId: string, nome: string, excetoId?: string): Promise<boolean>;
  abstract criar(usuarioId: string, nome: string, config: ConfigVisao): Promise<VisaoSalva>;
  abstract atualizar(
    usuarioId: string,
    id: string,
    dados: { nome?: string; config?: ConfigVisao },
  ): Promise<VisaoSalva | null>;
  /** true se apagou. */
  abstract apagar(usuarioId: string, id: string): Promise<boolean>;
}

const colunas = {
  id: visoesSalvas.id,
  nome: visoesSalvas.nome,
  config: visoesSalvas.config,
  criadoEm: visoesSalvas.criadoEm,
  atualizadoEm: visoesSalvas.atualizadoEm,
};

type Linha = { [K in keyof typeof colunas]: (typeof colunas)[K]['_']['data'] };
const paraVisao = (l: Linha): VisaoSalva => ({ ...l, config: l.config as ConfigVisao });

@Injectable()
export class VisoesSalvasRepositorioDrizzle extends VisoesSalvasRepositorio {
  constructor(@Inject(DB) private readonly db: Db) {
    super();
  }

  async listar(usuarioId: string) {
    const linhas = await this.db
      .select(colunas)
      .from(visoesSalvas)
      .where(eq(visoesSalvas.usuarioId, usuarioId))
      .orderBy(desc(visoesSalvas.atualizadoEm), desc(visoesSalvas.criadoEm));
    return linhas.map(paraVisao);
  }

  async porId(usuarioId: string, id: string) {
    const [l] = await this.db
      .select(colunas)
      .from(visoesSalvas)
      .where(and(eq(visoesSalvas.usuarioId, usuarioId), eq(visoesSalvas.id, id)));
    return l ? paraVisao(l) : null;
  }

  async contar(usuarioId: string) {
    const [l] = await this.db
      .select({ n: count() })
      .from(visoesSalvas)
      .where(eq(visoesSalvas.usuarioId, usuarioId));
    return Number(l?.n ?? 0);
  }

  async nomeEmUso(usuarioId: string, nome: string, excetoId?: string) {
    const [l] = await this.db
      .select({ id: visoesSalvas.id })
      .from(visoesSalvas)
      .where(
        and(
          eq(visoesSalvas.usuarioId, usuarioId),
          sql`lower(${visoesSalvas.nome}) = lower(${nome})`,
          excetoId ? ne(visoesSalvas.id, excetoId) : undefined,
        ),
      )
      .limit(1);
    return !!l;
  }

  async criar(usuarioId: string, nome: string, config: ConfigVisao) {
    const [l] = await this.db
      .insert(visoesSalvas)
      .values({ usuarioId, nome, config })
      .returning(colunas);
    return paraVisao(l!);
  }

  async atualizar(usuarioId: string, id: string, dados: { nome?: string; config?: ConfigVisao }) {
    const [l] = await this.db
      .update(visoesSalvas)
      .set({
        ...(dados.nome !== undefined ? { nome: dados.nome } : {}),
        ...(dados.config !== undefined ? { config: dados.config } : {}),
        atualizadoEm: new Date(),
      })
      .where(and(eq(visoesSalvas.usuarioId, usuarioId), eq(visoesSalvas.id, id)))
      .returning(colunas);
    return l ? paraVisao(l) : null;
  }

  async apagar(usuarioId: string, id: string) {
    const linhas = await this.db
      .delete(visoesSalvas)
      .where(and(eq(visoesSalvas.usuarioId, usuarioId), eq(visoesSalvas.id, id)))
      .returning({ id: visoesSalvas.id });
    return linhas.length > 0;
  }
}
