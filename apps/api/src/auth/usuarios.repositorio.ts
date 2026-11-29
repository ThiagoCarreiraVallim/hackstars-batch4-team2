import { condutorIdDoUsername } from '@frota/auth';
import { condutores, telefonesPessoa, usuarioDepartamentos, usuarios, type Db } from '@frota/db';
import { variantesTelefoneE164 } from '@frota/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, inArray, ne, or, sql } from 'drizzle-orm';
import { DB } from '../core/tokens';

export type Usuario = typeof usuarios.$inferSelect;
export type DadosUsuario = Omit<
  typeof usuarios.$inferInsert,
  'id' | 'criadoEm' | 'atualizadoEm' | 'ultimoAcessoEm'
>;

export type PapeisUsuario = Pick<Usuario, 'papel' | 'papeisLogto' | 'sincronizadoEm'>;

/** Acesso a `usuarios`. O service depende desta abstração; nos testes, use um falso. */
export abstract class UsuariosRepositorio {
  abstract porLogtoId(logtoId: string): Promise<Usuario | null>;
  /** Pelo id de `usuarios` (token delegado, #99). */
  abstract porId(id: string): Promise<Usuario | null>;
  /** Insere ou, se o logtoId já existe, atualiza os dados vindos do Logto. */
  abstract salvarDoLogto(dados: DadosUsuario, acessoEm?: Date): Promise<Usuario>;
  abstract registrarAcesso(id: string, quando: Date): Promise<void>;
  /** Grava só os papéis vindos do Logto (#126), sem mexer no resto da linha. */
  abstract atualizarPapeis(id: string, dados: PapeisUsuario): Promise<void>;
  /** Ativos com `papeis_logto = []` (comando usuarios:sincronizar-papeis, #126). */
  abstract semPapeis(): Promise<Usuario[]>;
  /**
   * Cadastro único (condutores) com o mesmo e-mail ou com o telefone entre os da pessoa
   * (telefones_pessoa; aceita com ou sem o nono dígito). Username de pessoa (p_<id>, #56)
   * vincula pelo id antes do telefone e do e-mail.
   */
  abstract condutorPorContato(contato: {
    email?: string | null;
    telefone?: string | null;
    username?: string | null;
  }): Promise<{ id: string; filialId: string } | null>;
  /** C4: ids dos setores que o usuário acompanha (`usuario_departamentos`). */
  abstract departamentosDoUsuario(usuarioId: string): Promise<string[]>;
  /**
   * Outro usuário ativo já usa este WhatsApp? `digitos` = variantes só com dígitos (com e
   * sem o nono dígito). O Logto guarda o telefone assim e a sincronização copia para cá.
   */
  abstract outroAtivoComTelefone(digitos: string[], excetoLogtoId?: string): Promise<boolean>;
}

@Injectable()
export class UsuariosRepositorioDrizzle extends UsuariosRepositorio {
  constructor(@Inject(DB) private readonly db: Db) {
    super();
  }

  async porLogtoId(logtoId: string) {
    const [u] = await this.db.select().from(usuarios).where(eq(usuarios.logtoId, logtoId));
    return u ?? null;
  }

  async porId(id: string) {
    const [u] = await this.db.select().from(usuarios).where(eq(usuarios.id, id));
    return u ?? null;
  }

  async salvarDoLogto(dados: DadosUsuario, acessoEm?: Date) {
    const agora = new Date();
    const [u] = await this.db
      .insert(usuarios)
      .values({ ...dados, ultimoAcessoEm: acessoEm ?? null })
      .onConflictDoUpdate({
        target: usuarios.logtoId,
        set: {
          email: dados.email,
          nome: dados.nome,
          telefone: dados.telefone,
          papel: dados.papel,
          papeisLogto: dados.papeisLogto,
          sincronizadoEm: dados.sincronizadoEm,
          // undefined = não mexe (só a sincronização com o Logto informa a suspensão)
          ativo: dados.ativo,
          // não desfaz o vínculo com o cadastro feito antes
          condutorId: sql`coalesce(${usuarios.condutorId}, excluded.condutor_id)`,
          filialId: sql`coalesce(${usuarios.filialId}, excluded.filial_id)`,
          atualizadoEm: agora,
        },
      })
      .returning();
    return u!;
  }

  async registrarAcesso(id: string, quando: Date) {
    await this.db.update(usuarios).set({ ultimoAcessoEm: quando }).where(eq(usuarios.id, id));
  }

  async atualizarPapeis(id: string, dados: PapeisUsuario) {
    await this.db
      .update(usuarios)
      .set({ ...dados, atualizadoEm: new Date() })
      .where(eq(usuarios.id, id));
  }

  semPapeis() {
    return this.db
      .select()
      .from(usuarios)
      .where(and(eq(usuarios.ativo, true), sql`${usuarios.papeisLogto} = '[]'::jsonb`))
      .orderBy(usuarios.criadoEm);
  }

  async condutorPorContato({
    email,
    telefone,
    username,
  }: {
    email?: string | null;
    telefone?: string | null;
    username?: string | null;
  }) {
    const porId = condutorIdDoUsername(username);
    if (porId) {
      const [c] = await this.db
        .select({ id: condutores.id, filialId: condutores.filialId })
        .from(condutores)
        .where(eq(condutores.id, porId));
      if (c) return c;
    }
    const telefones = telefone ? variantesTelefoneE164(telefone) : [];
    const filtros = [
      email ? eq(condutores.email, email) : undefined,
      telefones.length
        ? inArray(
            condutores.id,
            this.db
              .select({ id: telefonesPessoa.condutorId })
              .from(telefonesPessoa)
              .where(inArray(telefonesPessoa.telefone, telefones)),
          )
        : undefined,
    ].filter((f) => f !== undefined);
    if (!filtros.length) return null;
    const [c] = await this.db
      .select({ id: condutores.id, filialId: condutores.filialId })
      .from(condutores)
      .where(or(...filtros))
      .limit(1);
    return c ?? null;
  }

  async departamentosDoUsuario(usuarioId: string) {
    const linhas = await this.db
      .select({ id: usuarioDepartamentos.departamentoId })
      .from(usuarioDepartamentos)
      .where(eq(usuarioDepartamentos.usuarioId, usuarioId));
    return linhas.map((l) => l.id);
  }

  async outroAtivoComTelefone(digitos: string[], excetoLogtoId?: string) {
    if (!digitos.length) return false;
    const [linha] = await this.db
      .select({ id: usuarios.id })
      .from(usuarios)
      .where(
        and(
          eq(usuarios.ativo, true),
          inArray(usuarios.telefone, digitos),
          excetoLogtoId ? ne(usuarios.logtoId, excetoLogtoId) : undefined,
        ),
      )
      .limit(1);
    return Boolean(linha);
  }
}
