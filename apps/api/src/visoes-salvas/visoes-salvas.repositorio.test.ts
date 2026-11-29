// Postgres real (DATABASE_URL_TESTE, banco migrado). Sem a variável: skipped.
import { usuarios } from '@frota/db';
import { eq } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { conectarTeste, describeComBanco, sufixo } from '../__fixtures__/banco';
import { CONFIG_VISAO } from '../__fixtures__/visoes-salvas';
import { erroPostgres } from '../comum/pg-erros.filter';
import { VisoesSalvasRepositorioDrizzle } from './visoes-salvas.repositorio';

describe('VisoesSalvasRepositorioDrizzle', () => {
  it('é um repositório de visões salvas', () => {
    expect(new VisoesSalvasRepositorioDrizzle({} as never)).toBeInstanceOf(
      VisoesSalvasRepositorioDrizzle,
    );
  });
});

describeComBanco('VisoesSalvasRepositorioDrizzle (Postgres real)', () => {
  const conexao = conectarTeste();
  const repo = new VisoesSalvasRepositorioDrizzle(conexao.db);
  const criados: string[] = [];
  afterAll(async () => {
    for (const id of criados) await conexao.db.delete(usuarios).where(eq(usuarios.id, id));
    await conexao.sql.end();
  });

  async function usuario() {
    const [u] = await conexao.db
      .insert(usuarios)
      .values({ logtoId: `teste-visao-${sufixo()}` })
      .returning({ id: usuarios.id });
    criados.push(u!.id);
    return u!.id;
  }

  it('cria, lista, renomeia e apaga só do dono; nome único sem caixa', async () => {
    const dono = await usuario();
    const outro = await usuario();
    const a = await repo.criar(dono, 'Diesel por cidade', CONFIG_VISAO);
    await repo.criar(outro, 'Do outro', CONFIG_VISAO);
    expect(a.config).toEqual(CONFIG_VISAO);
    expect(await repo.contar(dono)).toBe(1);
    expect(await repo.nomeEmUso(dono, 'DIESEL POR CIDADE')).toBe(true);
    expect(await repo.nomeEmUso(dono, 'diesel por cidade', a.id)).toBe(false);
    expect((await repo.listar(dono)).map((v) => v.nome)).toEqual(['Diesel por cidade']);
    expect(await repo.porId(outro, a.id)).toBeNull();

    const erro = await repo.criar(dono, 'diesel POR cidade', CONFIG_VISAO).catch((e) => e);
    expect(erroPostgres(erro)?.code).toBe('23505');

    const b = await repo.atualizar(dono, a.id, { nome: 'Renomeada' });
    expect(b?.nome).toBe('Renomeada');
    expect(await repo.atualizar(outro, a.id, { nome: 'X' })).toBeNull();
    expect(await repo.apagar(outro, a.id)).toBe(false);
    expect(await repo.apagar(dono, a.id)).toBe(true);
    expect(await repo.listar(dono)).toEqual([]);
  });
});
