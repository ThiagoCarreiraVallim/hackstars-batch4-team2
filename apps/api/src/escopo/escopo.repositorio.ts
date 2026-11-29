import { departamentos, filiais, usuarioDepartamentos, usuarios, type Db } from '@frota/db';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { DB } from '../core/tokens';
import type { GestorFilialResposta, SetorResposta } from './escopo.schema';

export interface UsuarioDoEscopo {
  id: string;
  logtoId: string;
  papel: string | null;
  papeisLogto: string[];
}

export abstract class EscopoRepositorio {
  /** Usuários com o papel `gestor_filial` (ativos), com a filial e os setores que acompanham. */
  abstract gestoresFilial(filialId?: string): Promise<GestorFilialResposta[]>;
  abstract usuarioPorLogtoId(logtoId: string): Promise<UsuarioDoEscopo | null>;
  abstract setoresDoUsuario(usuarioId: string): Promise<SetorResposta[]>;
  abstract departamentosPorIds(ids: string[]): Promise<SetorResposta[]>;
  /** Substitui o conjunto de setores do usuário numa transação. */
  abstract substituirSetores(usuarioId: string, ids: string[], criadoPor: string): Promise<void>;
  /** Opções do FiltroBar: `ids` indefinido = todas. */
  abstract opcoesFiliais(ids?: string[]): Promise<{ id: string; nome: string }[]>;
  /** Só departamentos ativos; `ids` indefinido = todos os ativos. */
  abstract opcoesDepartamentos(ids?: string[]): Promise<{ id: string; nome: string }[]>;
}

@Injectable()
export class EscopoRepositorioDrizzle extends EscopoRepositorio {
  constructor(@Inject(DB) private readonly db: Db) {
    super();
  }

  async gestoresFilial(filialId?: string) {
    const linhas = await this.db
      .select({
        usuarioId: usuarios.id,
        logtoId: usuarios.logtoId,
        nome: usuarios.nome,
        filialId: filiais.id,
        filialNome: filiais.nome,
      })
      .from(usuarios)
      .leftJoin(filiais, eq(filiais.id, usuarios.filialId))
      .where(
        and(
          eq(usuarios.ativo, true),
          sql`${usuarios.papeisLogto} @> ${JSON.stringify(['gestor_filial'])}::jsonb`,
          filialId ? eq(usuarios.filialId, filialId) : undefined,
        ),
      )
      .orderBy(asc(usuarios.nome), asc(usuarios.logtoId));
    if (!linhas.length) return [];

    const setores = await this.db
      .select({
        usuarioId: usuarioDepartamentos.usuarioId,
        id: departamentos.id,
        nome: departamentos.nome,
        ativo: departamentos.ativo,
      })
      .from(usuarioDepartamentos)
      .innerJoin(departamentos, eq(departamentos.id, usuarioDepartamentos.departamentoId))
      .where(
        inArray(
          usuarioDepartamentos.usuarioId,
          linhas.map((l) => l.usuarioId),
        ),
      )
      .orderBy(asc(departamentos.nome));

    return linhas.map((l) => ({
      usuarioId: l.usuarioId,
      logtoId: l.logtoId,
      nome: l.nome,
      filial: l.filialId ? { id: l.filialId, nome: l.filialNome! } : null,
      departamentos: setores
        .filter((s) => s.usuarioId === l.usuarioId)
        .map(({ id, nome, ativo }) => ({ id, nome, ativo })),
    }));
  }

  async usuarioPorLogtoId(logtoId: string) {
    const [u] = await this.db
      .select({
        id: usuarios.id,
        logtoId: usuarios.logtoId,
        papel: usuarios.papel,
        papeisLogto: usuarios.papeisLogto,
      })
      .from(usuarios)
      .where(eq(usuarios.logtoId, logtoId));
    return u ?? null;
  }

  setoresDoUsuario(usuarioId: string) {
    return this.db
      .select({ id: departamentos.id, nome: departamentos.nome, ativo: departamentos.ativo })
      .from(usuarioDepartamentos)
      .innerJoin(departamentos, eq(departamentos.id, usuarioDepartamentos.departamentoId))
      .where(eq(usuarioDepartamentos.usuarioId, usuarioId))
      .orderBy(asc(departamentos.nome));
  }

  async departamentosPorIds(ids: string[]) {
    if (!ids.length) return [];
    return this.db
      .select({ id: departamentos.id, nome: departamentos.nome, ativo: departamentos.ativo })
      .from(departamentos)
      .where(inArray(departamentos.id, ids));
  }

  async substituirSetores(usuarioId: string, ids: string[], criadoPor: string) {
    await this.db.transaction(async (tx) => {
      await tx.delete(usuarioDepartamentos).where(eq(usuarioDepartamentos.usuarioId, usuarioId));
      await tx
        .insert(usuarioDepartamentos)
        .values(ids.map((departamentoId) => ({ usuarioId, departamentoId, criadoPor })));
    });
  }

  opcoesFiliais(ids?: string[]) {
    if (ids && !ids.length) return Promise.resolve([]);
    return this.db
      .select({ id: filiais.id, nome: filiais.nome })
      .from(filiais)
      .where(ids ? inArray(filiais.id, ids) : undefined)
      .orderBy(asc(filiais.nome));
  }

  opcoesDepartamentos(ids?: string[]) {
    if (ids && !ids.length) return Promise.resolve([]);
    return this.db
      .select({ id: departamentos.id, nome: departamentos.nome })
      .from(departamentos)
      .where(and(eq(departamentos.ativo, true), ids ? inArray(departamentos.id, ids) : undefined))
      .orderBy(asc(departamentos.nome));
  }
}
