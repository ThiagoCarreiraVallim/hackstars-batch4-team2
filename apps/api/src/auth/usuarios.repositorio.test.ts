import { afterAll, expect, it } from 'vitest';
import { conectarTeste, describeComBanco, sufixo } from '../__fixtures__/banco';
import { UsuariosRepositorioDrizzle } from './usuarios.repositorio';

describeComBanco('UsuariosRepositorioDrizzle (Postgres real)', () => {
  const conexao = conectarTeste();
  const repo = new UsuariosRepositorioDrizzle(conexao.db);
  afterAll(() => conexao.sql.end());

  it('insere, atualiza pelo logtoId e registra acesso', async () => {
    const logtoId = `teste-${sufixo()}`;
    const criado = await repo.salvarDoLogto({ logtoId, nome: 'Primeiro', papeisLogto: [] });
    const atualizado = await repo.salvarDoLogto({
      logtoId,
      nome: 'Segundo',
      papel: 'gestao_frota',
      papeisLogto: ['gestao_frota'],
    });
    expect(atualizado.id).toBe(criado.id);
    expect(atualizado).toMatchObject({ nome: 'Segundo', papel: 'gestao_frota' });

    const quando = new Date('2026-11-28T12:00:00Z');
    await repo.registrarAcesso(criado.id, quando);
    expect((await repo.porLogtoId(logtoId))?.ultimoAcessoEm).toEqual(quando);
  });

  it('ativo só muda quando a sincronização informa', async () => {
    const logtoId = `teste-${sufixo()}`;
    await repo.salvarDoLogto({ logtoId, papeisLogto: [], ativo: false });
    expect(await repo.salvarDoLogto({ logtoId, nome: 'X', papeisLogto: [] })).toMatchObject({
      ativo: false,
    });
    expect(await repo.salvarDoLogto({ logtoId, papeisLogto: [], ativo: true })).toMatchObject({
      ativo: true,
    });
  });

  it('sem e-mail nem telefone não procura cadastro', async () => {
    expect(await repo.condutorPorContato({})).toBeNull();
    expect(await repo.condutorPorContato({ telefone: '0000' })).toBeNull();
  });
});
