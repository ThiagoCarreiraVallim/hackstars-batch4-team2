// Postgres real (DATABASE_URL_TESTE, banco migrado e com seed). Sem a variável: skipped.
import { usuarios } from '@frota/db';
import { eq } from 'drizzle-orm';
import { afterAll, expect, it } from 'vitest';
import { conectarTeste, describeComBanco, sufixo } from '../__fixtures__/banco';
import { NAO_EXISTE, PESSOAS } from '../__fixtures__/cenario';
import { AgenteIdentidadeRepositorioDrizzle } from './agente-identidade.repositorio';

describeComBanco('AgenteIdentidadeRepositorioDrizzle (Postgres real)', () => {
  const conexao = conectarTeste();
  const repo = new AgenteIdentidadeRepositorioDrizzle(conexao.db);
  afterAll(() => conexao.sql.end());

  it('usuário ativo pelo telefone; inativo não aparece; consentimento grava e revoga', async () => {
    const telefone = `55659${String(Date.now()).slice(-8)}`;
    const [ativo] = await conexao.db
      .insert(usuarios)
      .values({
        logtoId: `teste-${sufixo()}`,
        nome: 'Helena',
        telefone,
        papeisLogto: ['diretoria'],
      })
      .returning();
    await conexao.db
      .insert(usuarios)
      .values({ logtoId: `teste-${sufixo()}`, telefone, papeisLogto: [], ativo: false });

    const achados = await repo.usuariosPorTelefone([telefone]);
    expect(achados).toEqual([
      {
        id: ativo!.id,
        logtoId: ativo!.logtoId,
        nome: 'Helena',
        papeis: ['diretoria'],
        condutorId: null,
        consentimentoEm: null,
      },
    ]);
    expect(await repo.usuariosPorTelefone([])).toEqual([]);

    const quando = new Date('2026-11-28T12:00:00Z');
    await repo.definirConsentimento(ativo!.id, quando);
    expect((await repo.usuario(ativo!.id))?.consentimentoEm).toEqual(quando);
    await repo.definirConsentimento(ativo!.id, null);
    expect((await repo.usuario(ativo!.id))?.consentimentoEm).toBeNull();

    await conexao.db.update(usuarios).set({ ativo: false }).where(eq(usuarios.id, ativo!.id));
    expect(await repo.usuario(ativo!.id)).toBeNull();
  });

  it('condutor pelos telefones da pessoa (seed) e por id', async () => {
    const joao = await repo.condutorPorTelefones(['+5566999990001']);
    expect(joao).toMatchObject({ id: PESSOAS.joao, papel: 'condutor' });
    expect(await repo.condutorPorTelefones([])).toBeNull();
    expect(await repo.condutorPorTelefones(['+5566900000000'])).toBeNull();
    expect((await repo.condutor(PESSOAS.joao))?.id).toBe(PESSOAS.joao);
    expect(await repo.condutor(NAO_EXISTE)).toBeNull();
    expect(await repo.usuariosDoCondutor(NAO_EXISTE)).toEqual([]);
  });
});
