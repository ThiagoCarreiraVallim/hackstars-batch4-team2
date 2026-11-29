import { departamentos, filiais, usuarioDepartamentos, usuarios, type Db } from '@frota/db';
import type { Papel } from '@frota/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, inArray, or, sql } from 'drizzle-orm';
import { DB } from '../core/tokens';
import type { GestorFilial, Opcao, Setor } from './escopo.schema';

export interface UsuarioAlvo {
  id: string;
  papel: Papel | null;
  papeisLogto: string[];
}

export abstract class EscopoRepositorio {
  /** Usuários com papel `gestor_filial` (principal ou entre os do Logto), com os setores. */
  abstract gestoresFilial(filialId?: string): Promise<GestorFilial[]>;
  abstract usuarioPorLogtoId(logtoId: string): Promise<UsuarioAlvo | null>;
  abstract setoresDoUsuario(usuarioId: string): Promise<Setor[]>;
  abstract departamentosPorIds(ids: string[]): Promise<Setor[]>;
  /** Substitui o conjunto de setores do usuário numa transação. */
  abstract definirSetores(usuarioId: string, ids: string[], criadoPor: string): Promise<void>;
  /** `ids` undefined = todas as filiais. */
  abstract filiais(ids?: string[]): Promise<Opcao[]>;
  /** `ids` undefined = todos os ativos; com ids, esses (mesmo descontinuados). */
  abstract departamentos(ids?: string[]): Promise<Opcao[]>;
}

const ehGestorFilial = or(
  eq(usuarios.papel, 'gestor_filial'),
  sql`${usuarios.papeisLogto} @> '["gestor_filial"]'::jsonb`,
);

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
      .where(and(ehGestorFilial, filialId ? eq(usuarios.filialId, filialId) : undefined))
      .orderBy(asc(usuarios.nome));
    const ids = linhas.map((l) => l.usuarioId);
    const setores = ids.length
      ? await this.db
          .select({
            usuarioId: usuarioDepartamentos.usuarioId,
            id: departamentos.id,
            nome: departamentos.nome,
            ativo: departamentos.ativo,
          })
          .from(usuarioDepartamentos)
          .innerJoin(departamentos, eq(departamentos.id, usuarioDepartamentos.departamentoId))
          .where(inArray(usuarioDepartamentos.usuarioId, ids))
          .orderBy(asc(departamentos.nome))
      : [];
    return linhas.map((l): GestorFilial => ({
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
      .select({ id: usuarios.id, papel: usuarios.papel, papeisLogto: usuarios.papeisLogto })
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

  async definirSetores(usuarioId: string, ids: string[], criadoPor: string) {
    await this.db.transaction(async (tx) => {
      await tx.delete(usuarioDepartamentos).where(eq(usuarioDepartamentos.usuarioId, usuarioId));
      if (ids.length) {
        await tx
          .insert(usuarioDepartamentos)
          .values(ids.map((departamentoId) => ({ usuarioId, departamentoId, criadoPor })));
      }
    });
  }

  async filiais(ids?: string[]) {
    if (ids && !ids.length) return [];
    return this.db
      .select({ id: filiais.id, nome: filiais.nome })
      .from(filiais)
      .where(ids ? inArray(filiais.id, ids) : undefined)
      .orderBy(asc(filiais.nome));
  }

  async departamentos(ids?: string[]) {
    if (ids && !ids.length) return [];
    return this.db
      .select({ id: departamentos.id, nome: departamentos.nome })
      .from(departamentos)
      .where(ids ? inArray(departamentos.id, ids) : eq(departamentos.ativo, true))
      .orderBy(asc(departamentos.nome));
  }
}
