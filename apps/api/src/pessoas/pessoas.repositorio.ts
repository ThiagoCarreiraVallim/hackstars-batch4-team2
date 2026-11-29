import {
  condutores,
  departamentos,
  filiais,
  possesVeiculo,
  telefonesPessoa,
  veiculoCondutores,
  veiculos,
  type Db,
} from '@frota/db';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, inArray, isNull, ne } from 'drizzle-orm';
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
  /** Linha do cadastro (para conferir o escopo C4); null = não existe. */
  abstract pessoa(pessoaId: string): Promise<LinhaPessoa | null>;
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
  /** Cadastro, telefones, veículos vinculados e posse aberta; null = não existe. */
  abstract ficha(pessoaId: string): Promise<FichaLinha | null>;
}

/** Linha da ficha: CPF/CNH e telefones em claro (o service mascara). */
export interface FichaLinha {
  pessoa: LinhaPessoa;
  filial: string | null;
  departamento: string | null;
  telefones: TelefoneResposta[];
  veiculos: { id: string; placa: string; principal: boolean }[];
  posseAtual: { veiculoId: string; placa: string; inicio: Date } | null;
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

  async pessoa(pessoaId: string) {
    const [linha] = await this.db.select().from(condutores).where(eq(condutores.id, pessoaId));
    return linha ?? null;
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

  async ficha(pessoaId: string): Promise<FichaLinha | null> {
    const [linha] = await this.db
      .select({ pessoa: condutores, filial: filiais.nome, departamento: departamentos.nome })
      .from(condutores)
      .leftJoin(filiais, eq(filiais.id, condutores.filialId))
      .leftJoin(departamentos, eq(departamentos.id, condutores.departamentoId))
      .where(eq(condutores.id, pessoaId));
    if (!linha) return null;
    const [telefones, vinculados, fixos, [posse]] = await Promise.all([
      this.telefones(pessoaId),
      this.db
        .select({
          id: veiculos.id,
          placa: veiculos.placa,
          principal: veiculoCondutores.principal,
        })
        .from(veiculoCondutores)
        .innerJoin(veiculos, eq(veiculos.id, veiculoCondutores.veiculoId))
        .where(eq(veiculoCondutores.condutorId, pessoaId)),
      this.db
        .select({ id: veiculos.id, placa: veiculos.placa })
        .from(veiculos)
        .where(eq(veiculos.condutorId, pessoaId)),
      this.db
        .select({
          veiculoId: possesVeiculo.veiculoId,
          placa: veiculos.placa,
          inicio: possesVeiculo.inicio,
        })
        .from(possesVeiculo)
        .innerJoin(veiculos, eq(veiculos.id, possesVeiculo.veiculoId))
        .where(and(eq(possesVeiculo.condutorId, pessoaId), isNull(possesVeiculo.fim)))
        .orderBy(desc(possesVeiculo.inicio))
        .limit(1),
    ]);
    // condutor fixo (veiculos.condutor_id) conta como principal mesmo sem linha de vínculo
    const porId = new Map(vinculados.map((v) => [v.id, v]));
    for (const f of fixos) porId.set(f.id, { ...f, principal: true });
    return {
      ...linha,
      telefones,
      veiculos: [...porId.values()].sort((a, b) => a.placa.localeCompare(b.placa)),
      posseAtual: posse ?? null,
    };
  }
}
