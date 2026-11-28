import { condutores, telefonesPessoa, type Db } from '@frota/db';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, inArray, ne } from 'drizzle-orm';
import { DB } from '../core/tokens';
import type { AtualizarTelefone, NovoTelefone, TelefoneResposta } from './pessoas.schema';

export type LinhaPessoa = typeof condutores.$inferSelect;

export interface PessoaPorTelefone {
  pessoa: LinhaPessoa;
  /** E.164 que casou. */
  telefone: string;
}

/**
 * Cadastro de pessoas (tabela `condutores`) e os telefones delas (`telefones_pessoa`).
 * `condutores.telefone` é espelho do principal: trocar o principal atualiza a coluna (e o
 * trigger da migração 0003 mantém o resto em dia).
 */
export abstract class PessoasRepositorio {
  /** Pessoa ativa dona de um dos telefones (E.164, variantes do mesmo número). */
  abstract porTelefones(telefones: string[]): Promise<PessoaPorTelefone | null>;
  abstract existe(pessoaId: string): Promise<boolean>;
  abstract telefones(pessoaId: string): Promise<TelefoneResposta[]>;
  abstract adicionarTelefone(
    pessoaId: string,
    dados: NovoTelefone,
    agora: Date,
  ): Promise<TelefoneResposta>;
  abstract atualizarTelefone(
    pessoaId: string,
    telefoneId: string,
    dados: AtualizarTelefone,
  ): Promise<TelefoneResposta | null>;
  /** false = não existe. Não remove o principal (quem chama confere antes). */
  abstract removerTelefone(pessoaId: string, telefoneId: string): Promise<boolean>;
}

export const paraTelefone = (t: typeof telefonesPessoa.$inferSelect): TelefoneResposta => ({
  id: t.id,
  pessoaId: t.condutorId,
  telefone: t.telefone,
  principal: t.principal,
  verificado: t.verificado,
  criadoEm: t.criadoEm,
});

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

@Injectable()
export class PessoasRepositorioDrizzle extends PessoasRepositorio {
  constructor(@Inject(DB) private readonly db: Db) {
    super();
  }

  async porTelefones(telefones: string[]) {
    if (!telefones.length) return null;
    const [linha] = await this.db
      .select({ pessoa: condutores, telefone: telefonesPessoa.telefone })
      .from(telefonesPessoa)
      .innerJoin(condutores, eq(condutores.id, telefonesPessoa.condutorId))
      .where(and(inArray(telefonesPessoa.telefone, telefones), eq(condutores.ativo, true)))
      .orderBy(desc(telefonesPessoa.principal))
      .limit(1);
    return linha ?? null;
  }

  async existe(pessoaId: string) {
    const [linha] = await this.db
      .select({ id: condutores.id })
      .from(condutores)
      .where(eq(condutores.id, pessoaId));
    return Boolean(linha);
  }

  async telefones(pessoaId: string) {
    const linhas = await this.db
      .select()
      .from(telefonesPessoa)
      .where(eq(telefonesPessoa.condutorId, pessoaId))
      .orderBy(desc(telefonesPessoa.principal), asc(telefonesPessoa.criadoEm));
    return linhas.map(paraTelefone);
  }

  /** Torna `telefoneId` o principal e espelha em condutores.telefone (só dígitos). */
  private async tornarPrincipal(tx: Tx, pessoaId: string, telefoneId: string, telefone: string) {
    await tx
      .update(telefonesPessoa)
      .set({ principal: false })
      .where(and(eq(telefonesPessoa.condutorId, pessoaId), ne(telefonesPessoa.id, telefoneId)));
    await tx
      .update(telefonesPessoa)
      .set({ principal: true })
      .where(eq(telefonesPessoa.id, telefoneId));
    await tx
      .update(condutores)
      .set({ telefone: telefone.replace(/^\+/, '') })
      .where(eq(condutores.id, pessoaId));
  }

  async adicionarTelefone(pessoaId: string, d: NovoTelefone, agora: Date) {
    return this.db.transaction(async (tx) => {
      const [novo] = await tx
        .insert(telefonesPessoa)
        .values({
          condutorId: pessoaId,
          telefone: d.telefone,
          principal: false,
          verificado: d.verificado,
          criadoEm: agora,
        })
        .returning();
      const temPrincipal = await tx
        .select({ id: telefonesPessoa.id })
        .from(telefonesPessoa)
        .where(and(eq(telefonesPessoa.condutorId, pessoaId), eq(telefonesPessoa.principal, true)));
      // o primeiro número da pessoa vira o principal
      if (d.principal || temPrincipal.length === 0) {
        await this.tornarPrincipal(tx, pessoaId, novo!.id, novo!.telefone);
        return { ...paraTelefone(novo!), principal: true };
      }
      return paraTelefone(novo!);
    });
  }

  async atualizarTelefone(pessoaId: string, telefoneId: string, d: AtualizarTelefone) {
    return this.db.transaction(async (tx) => {
      const [atual] = await tx
        .select()
        .from(telefonesPessoa)
        .where(and(eq(telefonesPessoa.id, telefoneId), eq(telefonesPessoa.condutorId, pessoaId)));
      if (!atual) return null;
      if (d.verificado !== undefined) {
        await tx
          .update(telefonesPessoa)
          .set({ verificado: d.verificado })
          .where(eq(telefonesPessoa.id, telefoneId));
      }
      if (d.principal && !atual.principal) {
        await this.tornarPrincipal(tx, pessoaId, telefoneId, atual.telefone);
      }
      const [depois] = await tx
        .select()
        .from(telefonesPessoa)
        .where(eq(telefonesPessoa.id, telefoneId));
      return paraTelefone(depois!);
    });
  }

  async removerTelefone(pessoaId: string, telefoneId: string) {
    const apagados = await this.db
      .delete(telefonesPessoa)
      .where(
        and(
          eq(telefonesPessoa.id, telefoneId),
          eq(telefonesPessoa.condutorId, pessoaId),
          eq(telefonesPessoa.principal, false),
        ),
      )
      .returning({ id: telefonesPessoa.id });
    return apagados.length > 0;
  }
}
