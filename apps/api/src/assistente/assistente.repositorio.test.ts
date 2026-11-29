// Postgres real (DATABASE_URL_TESTE, banco migrado). Sem a variável: skipped.
import { usuarios } from '@frota/db';
import { eq } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { conectarTeste, describeComBanco, sufixo } from '../__fixtures__/banco';
import { AssistenteConversasRepositorioDrizzle } from './assistente.repositorio';

describe('AssistenteConversasRepositorioDrizzle', () => {
  it('é um repositório de conversas', () => {
    expect(new AssistenteConversasRepositorioDrizzle({} as never)).toBeInstanceOf(
      AssistenteConversasRepositorioDrizzle,
    );
  });
});

describeComBanco('AssistenteConversasRepositorioDrizzle (Postgres real)', () => {
  const conexao = conectarTeste();
  const repo = new AssistenteConversasRepositorioDrizzle(conexao.db);
  const criados: string[] = [];
  afterAll(async () => {
    for (const id of criados) await conexao.db.delete(usuarios).where(eq(usuarios.id, id));
    await conexao.sql.end();
  });

  async function usuario() {
    const [u] = await conexao.db
      .insert(usuarios)
      .values({ logtoId: `teste-assistente-${sufixo()}` })
      .returning({ id: usuarios.id });
    criados.push(u!.id);
    return u!.id;
  }

  it('cria, lista, toca e apaga só do dono', async () => {
    const dono = await usuario();
    const outro = await usuario();
    const a = await repo.criar(dono, 'diesel de outubro');
    const b = await repo.criar(dono, 'checklists');
    await repo.criar(outro, 'do outro');
    expect((await repo.listar(dono)).map((c) => c.titulo)).toEqual([
      'checklists',
      'diesel de outubro',
    ]);
    expect(await repo.porId(outro, a.id)).toBeNull();
    expect(await repo.tocar(outro, a.id)).toBeNull();

    const tocada = await repo.tocar(dono, a.id, new Date(Date.now() + 60_000));
    expect(tocada!.atualizadoEm.getTime()).toBeGreaterThan(b.atualizadoEm.getTime());
    expect((await repo.listar(dono)).map((c) => c.id)).toEqual([a.id, b.id]);
    expect(await repo.listar(dono, 1)).toHaveLength(1);

    expect(await repo.apagar(outro, a.id)).toBe(false);
    expect(await repo.apagar(dono, a.id)).toBe(true);
    expect(await repo.porId(dono, a.id)).toBeNull();
  });

  it('título vazio ou longo é barrado pelo banco; apagar o usuário leva as conversas', async () => {
    const dono = await usuario();
    for (const titulo of ['', 'x'.repeat(61)]) {
      const erro = await repo.criar(dono, titulo).catch((e) => e);
      // check_violation (o Drizzle embrulha o erro do driver em cause)
      expect(erro.cause?.code ?? erro.code).toBe('23514');
    }
    const c = await repo.criar(dono, 'vai junto');
    await conexao.db.delete(usuarios).where(eq(usuarios.id, dono));
    expect(await repo.porId(dono, c.id)).toBeNull();
  });
});
