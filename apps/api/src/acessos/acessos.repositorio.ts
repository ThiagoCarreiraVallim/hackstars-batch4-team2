// Acesso das pessoas (cadastro único em `condutores` + conta em `usuarios`) para o login por
// celular (#56). O service depende da classe abstrata; nos testes, use o falso de
// `src/__fixtures__/acessos.ts`.
import { condutores, subunidades, telefonesPessoa, usuarios, type Db } from '@frota/db';
import type { Papel } from '@frota/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, ilike, inArray, or, type SQL } from 'drizzle-orm';
import { DB } from '../core/tokens';

export interface PessoaAcesso {
  pessoaId: string;
  nome: string;
  papel: Papel;
  filialId: string;
  /** Nome da subunidade (centro de custo) da pessoa. */
  departamento: string | null;
  ativo: boolean;
  cadastroBloqueado: boolean;
  /** E.164, o principal primeiro. */
  telefones: string[];
  /** Conta em `usuarios` (null = ainda sem acesso). */
  usuarioId: string | null;
  logtoId: string | null;
  trocarSenha: boolean;
  bloqueadoAte: Date | null;
  ultimoAcessoEm: Date | null;
}

export interface FiltroAcessos {
  /** undefined = todas as filiais. */
  filialIds?: string[];
  /** undefined = todos os papéis. */
  papeis?: Papel[];
  /** Pessoa que entra na lista mesmo fora dos filtros de papel (o próprio ator). */
  incluirPessoaId?: string | null;
  busca?: string;
  limite: number;
  offset: number;
}

export abstract class AcessosRepositorio {
  abstract pessoaPorTelefones(telefonesE164: string[]): Promise<PessoaAcesso | null>;
  abstract pessoa(id: string): Promise<PessoaAcesso | null>;
  abstract listar(filtro: FiltroAcessos): Promise<{ itens: PessoaAcesso[]; total: number }>;
  /** Depois do reset: exige troca e limpa o espelho do bloqueio. */
  abstract marcarReset(logtoId: string): Promise<void>;
  abstract marcarSenhaTrocada(logtoId: string, quando: Date): Promise<void>;
  /** PostSignIn: grava `ultimo_acesso_em`; devolve o id em `usuarios` (null se não achar). */
  abstract registrarLogin(logtoId: string, quando: Date): Promise<string | null>;
  /** Identifier.Lockout: grava `bloqueado_ate` nas contas da pessoa; devolve um id. */
  abstract registrarBloqueio(condutorId: string, ate: Date): Promise<string | null>;
}

@Injectable()
export class AcessosRepositorioDrizzle extends AcessosRepositorio {
  constructor(@Inject(DB) private readonly db: Db) {
    super();
  }

  private colunas() {
    return {
      pessoaId: condutores.id,
      nome: condutores.nome,
      papel: condutores.papel,
      filialId: condutores.filialId,
      departamento: subunidades.nome,
      ativo: condutores.ativo,
      cadastroBloqueado: condutores.cadastroBloqueado,
    };
  }

  /** Completa as linhas com telefones e a conta mais recente em `usuarios`. */
  private async completar(
    linhas: Omit<
      PessoaAcesso,
      'telefones' | 'usuarioId' | 'logtoId' | 'trocarSenha' | 'bloqueadoAte' | 'ultimoAcessoEm'
    >[],
  ): Promise<PessoaAcesso[]> {
    if (!linhas.length) return [];
    const ids = linhas.map((l) => l.pessoaId);
    const [fones, contas] = await Promise.all([
      this.db
        .select({ condutorId: telefonesPessoa.condutorId, telefone: telefonesPessoa.telefone })
        .from(telefonesPessoa)
        .where(inArray(telefonesPessoa.condutorId, ids))
        .orderBy(desc(telefonesPessoa.principal), asc(telefonesPessoa.criadoEm)),
      this.db
        .select()
        .from(usuarios)
        .where(inArray(usuarios.condutorId, ids))
        .orderBy(desc(usuarios.criadoEm)),
    ]);
    return linhas.map((l) => {
      const conta = contas.find((c) => c.condutorId === l.pessoaId);
      return {
        ...l,
        telefones: fones.filter((f) => f.condutorId === l.pessoaId).map((f) => f.telefone),
        usuarioId: conta?.id ?? null,
        logtoId: conta?.logtoId ?? null,
        trocarSenha: conta?.trocarSenha ?? false,
        bloqueadoAte: conta?.bloqueadoAte ?? null,
        ultimoAcessoEm: conta?.ultimoAcessoEm ?? null,
      };
    });
  }

  private base() {
    return this.db
      .select(this.colunas())
      .from(condutores)
      .leftJoin(subunidades, eq(subunidades.id, condutores.subunidadeId));
  }

  async pessoaPorTelefones(telefonesE164: string[]) {
    if (!telefonesE164.length) return null;
    const linhas = await this.base()
      .where(
        inArray(
          condutores.id,
          this.db
            .select({ id: telefonesPessoa.condutorId })
            .from(telefonesPessoa)
            .where(inArray(telefonesPessoa.telefone, telefonesE164)),
        ),
      )
      .limit(1);
    return (await this.completar(linhas))[0] ?? null;
  }

  async pessoa(id: string) {
    const linhas = await this.base().where(eq(condutores.id, id));
    return (await this.completar(linhas))[0] ?? null;
  }

  async listar(f: FiltroAcessos) {
    const filtros: (SQL | undefined)[] = [
      f.filialIds ? inArray(condutores.filialId, f.filialIds) : undefined,
      f.busca ? ilike(condutores.nome, `%${f.busca}%`) : undefined,
    ];
    let onde = and(...filtros.filter(Boolean));
    if (f.papeis) {
      const papel = and(onde, inArray(condutores.papel, f.papeis));
      onde = f.incluirPessoaId ? or(papel, eq(condutores.id, f.incluirPessoaId)) : papel;
    }
    const [linhas, [total]] = await Promise.all([
      this.base().where(onde).orderBy(asc(condutores.nome)).limit(f.limite).offset(f.offset),
      this.db.select({ n: count() }).from(condutores).where(onde),
    ]);
    return { itens: await this.completar(linhas), total: total?.n ?? 0 };
  }

  async marcarReset(logtoId: string) {
    await this.db
      .update(usuarios)
      .set({ trocarSenha: true, bloqueadoAte: null, atualizadoEm: new Date() })
      .where(eq(usuarios.logtoId, logtoId));
  }

  async marcarSenhaTrocada(logtoId: string, quando: Date) {
    await this.db
      .update(usuarios)
      .set({ trocarSenha: false, senhaTrocadaEm: quando, atualizadoEm: quando })
      .where(eq(usuarios.logtoId, logtoId));
  }

  async registrarLogin(logtoId: string, quando: Date) {
    const [u] = await this.db
      .update(usuarios)
      .set({ ultimoAcessoEm: quando, bloqueadoAte: null })
      .where(eq(usuarios.logtoId, logtoId))
      .returning({ id: usuarios.id });
    return u?.id ?? null;
  }

  async registrarBloqueio(condutorId: string, ate: Date) {
    const [u] = await this.db
      .update(usuarios)
      .set({ bloqueadoAte: ate })
      .where(eq(usuarios.condutorId, condutorId))
      .returning({ id: usuarios.id });
    return u?.id ?? null;
  }
}
