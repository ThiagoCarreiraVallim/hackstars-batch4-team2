import { condutores, telefonesPessoa, usuarios, type Db } from '@frota/db';
import type { Papel } from '@frota/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { DB } from '../core/tokens';

export interface UsuarioIdentidade {
  id: string;
  logtoId: string;
  nome: string | null;
  papeis: string[];
  condutorId: string | null;
  consentimentoEm: Date | null;
}

export interface CondutorIdentidade {
  id: string;
  nome: string;
  papel: Papel;
}

/**
 * Leitura de `usuarios` e `condutores` para o agente saber quem fala. Só devolve quem está
 * ativo: usuário suspenso no Logto (`usuarios.ativo = false`) e cadastro inativo não são
 * atendidos. O service depende desta abstração; nos testes, use um falso.
 */
export abstract class AgenteIdentidadeRepositorio {
  /** `digitos` = variantes só com dígitos (como o Logto guarda em `usuarios.telefone`). */
  abstract usuariosPorTelefone(digitos: string[]): Promise<UsuarioIdentidade[]>;
  /** Usuários ativos ligados ao cadastro (`usuarios.condutor_id`). */
  abstract usuariosDoCondutor(condutorId: string): Promise<UsuarioIdentidade[]>;
  abstract usuario(usuarioId: string): Promise<UsuarioIdentidade | null>;
  /** Cadastro ativo dono de um dos telefones (E.164, `telefones_pessoa`). */
  abstract condutorPorTelefones(e164: string[]): Promise<CondutorIdentidade | null>;
  abstract condutor(condutorId: string): Promise<CondutorIdentidade | null>;
  /** null = revoga. */
  abstract definirConsentimento(usuarioId: string, quando: Date | null): Promise<void>;
}

const colunasUsuario = {
  id: usuarios.id,
  logtoId: usuarios.logtoId,
  nome: usuarios.nome,
  papeis: usuarios.papeisLogto,
  condutorId: usuarios.condutorId,
  consentimentoEm: usuarios.agenteConsentimentoEm,
};

const colunasCondutor = { id: condutores.id, nome: condutores.nome, papel: condutores.papel };

@Injectable()
export class AgenteIdentidadeRepositorioDrizzle extends AgenteIdentidadeRepositorio {
  constructor(@Inject(DB) private readonly db: Db) {
    super();
  }

  async usuariosPorTelefone(digitos: string[]) {
    if (!digitos.length) return [];
    return this.db
      .select(colunasUsuario)
      .from(usuarios)
      .where(and(eq(usuarios.ativo, true), inArray(usuarios.telefone, digitos)))
      .limit(2);
  }

  async usuariosDoCondutor(condutorId: string) {
    return this.db
      .select(colunasUsuario)
      .from(usuarios)
      .where(and(eq(usuarios.ativo, true), eq(usuarios.condutorId, condutorId)))
      .limit(2);
  }

  async usuario(usuarioId: string) {
    const [u] = await this.db
      .select(colunasUsuario)
      .from(usuarios)
      .where(and(eq(usuarios.id, usuarioId), eq(usuarios.ativo, true)));
    return u ?? null;
  }

  async condutorPorTelefones(e164: string[]) {
    if (!e164.length) return null;
    const [c] = await this.db
      .select(colunasCondutor)
      .from(telefonesPessoa)
      .innerJoin(condutores, eq(condutores.id, telefonesPessoa.condutorId))
      .where(and(inArray(telefonesPessoa.telefone, e164), eq(condutores.ativo, true)))
      .orderBy(desc(telefonesPessoa.principal))
      .limit(1);
    return c ?? null;
  }

  async condutor(condutorId: string) {
    const [c] = await this.db
      .select(colunasCondutor)
      .from(condutores)
      .where(and(eq(condutores.id, condutorId), eq(condutores.ativo, true)));
    return c ?? null;
  }

  async definirConsentimento(usuarioId: string, quando: Date | null) {
    await this.db
      .update(usuarios)
      .set({ agenteConsentimentoEm: quando, atualizadoEm: new Date() })
      .where(eq(usuarios.id, usuarioId));
  }
}
