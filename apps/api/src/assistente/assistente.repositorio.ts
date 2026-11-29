import { assistenteConversas, type Db } from '@frota/db';
import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq } from 'drizzle-orm';
import { DB } from '../core/tokens';
import type { Conversa } from './assistente.schema';

/** Conversas do assistente. Toda operação recebe o dono: nunca se lê a conversa de outra pessoa. */
export abstract class AssistenteConversasRepositorio {
  /** Mais recente primeiro (atualizado_em). */
  abstract listar(usuarioId: string, limite?: number): Promise<Conversa[]>;
  abstract porId(usuarioId: string, id: string): Promise<Conversa | null>;
  abstract criar(usuarioId: string, titulo: string): Promise<Conversa>;
  /** Marca a atividade (novo turno); null se a conversa não é do dono. */
  abstract tocar(usuarioId: string, id: string, quando?: Date): Promise<Conversa | null>;
  /** true se apagou. */
  abstract apagar(usuarioId: string, id: string): Promise<boolean>;
}

const colunas = {
  id: assistenteConversas.id,
  titulo: assistenteConversas.titulo,
  criadoEm: assistenteConversas.criadoEm,
  atualizadoEm: assistenteConversas.atualizadoEm,
};

const doDono = (usuarioId: string, id: string) =>
  and(eq(assistenteConversas.usuarioId, usuarioId), eq(assistenteConversas.id, id));

@Injectable()
export class AssistenteConversasRepositorioDrizzle extends AssistenteConversasRepositorio {
  constructor(@Inject(DB) private readonly db: Db) {
    super();
  }

  listar(usuarioId: string, limite = 100) {
    return this.db
      .select(colunas)
      .from(assistenteConversas)
      .where(eq(assistenteConversas.usuarioId, usuarioId))
      .orderBy(desc(assistenteConversas.atualizadoEm), desc(assistenteConversas.criadoEm))
      .limit(limite);
  }

  async porId(usuarioId: string, id: string) {
    const [l] = await this.db
      .select(colunas)
      .from(assistenteConversas)
      .where(doDono(usuarioId, id));
    return l ?? null;
  }

  async criar(usuarioId: string, titulo: string) {
    const [l] = await this.db
      .insert(assistenteConversas)
      .values({ usuarioId, titulo })
      .returning(colunas);
    return l!;
  }

  async tocar(usuarioId: string, id: string, quando = new Date()) {
    const [l] = await this.db
      .update(assistenteConversas)
      .set({ atualizadoEm: quando })
      .where(doDono(usuarioId, id))
      .returning(colunas);
    return l ?? null;
  }

  async apagar(usuarioId: string, id: string) {
    const linhas = await this.db
      .delete(assistenteConversas)
      .where(doDono(usuarioId, id))
      .returning({ id: assistenteConversas.id });
    return linhas.length > 0;
  }
}
