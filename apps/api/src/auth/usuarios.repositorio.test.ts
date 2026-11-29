import { departamentos, usuarioDepartamentos } from '@frota/db';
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

  it('acha a pessoa por qualquer um dos telefones dela (telefones_pessoa)', async () => {
    const joao = 'c0000000-0000-4000-8000-000000000001';
    // principal sem o nono dígito e o segundo número do seed
    expect((await repo.condutorPorContato({ telefone: '556699990001' }))?.id).toBe(joao);
    expect((await repo.condutorPorContato({ telefone: '5566999990021' }))?.id).toBe(joao);
    expect(await repo.condutorPorContato({ telefone: '5566900000000' })).toBeNull();
  });

  it('lista os setores que o usuário acompanha', async () => {
    const u = await repo.salvarDoLogto({ logtoId: `teste-${sufixo()}`, papeisLogto: [] });
    expect(await repo.departamentosDoUsuario(u.id)).toEqual([]);
    const [d] = await conexao.db.select({ id: departamentos.id }).from(departamentos).limit(1);
    await conexao.db
      .insert(usuarioDepartamentos)
      .values({ usuarioId: u.id, departamentoId: d!.id });
    expect(await repo.departamentosDoUsuario(u.id)).toEqual([d!.id]);
  });
});
