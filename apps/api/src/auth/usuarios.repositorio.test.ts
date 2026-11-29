import { usuarioDemo } from '@frota/auth';
import { somenteDigitos } from '@frota/domain';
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
    expect((await repo.porId(criado.id))?.logtoId).toBe(logtoId);
    expect(await repo.porId('00000000-0000-4000-8000-000000000999')).toBeNull();
    expect(atualizado).toMatchObject({ nome: 'Segundo', papel: 'gestao_frota' });

    const quando = new Date('2026-11-28T12:00:00Z');
    await repo.registrarAcesso(criado.id, quando);
    expect((await repo.porLogtoId(logtoId))?.ultimoAcessoEm).toEqual(quando);
  });

  it('atualiza só os papéis e lista quem está sem papel (#126)', async () => {
    const logtoId = `teste-${sufixo()}`;
    const criado = await repo.salvarDoLogto({ logtoId, nome: 'Sem papel', papeisLogto: [] });
    expect((await repo.semPapeis()).map((u) => u.id)).toContain(criado.id);

    const quando = new Date('2026-11-28T12:00:00Z');
    await repo.atualizarPapeis(criado.id, {
      papel: 'diretoria',
      papeisLogto: ['diretoria'],
      sincronizadoEm: quando,
    });
    expect(await repo.porId(criado.id)).toMatchObject({
      nome: 'Sem papel',
      papel: 'diretoria',
      papeisLogto: ['diretoria'],
      sincronizadoEm: quando,
    });
    expect((await repo.semPapeis()).map((u) => u.id)).not.toContain(criado.id);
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

  it('demo_condutor do bootstrap do Logto casa com o João do seed pelo celular', async () => {
    const joao = 'c0000000-0000-4000-8000-000000000001';
    const demo = usuarioDemo('condutor', 'senha-demo');
    expect(
      (
        await repo.condutorPorContato({
          username: demo.username,
          telefone: somenteDigitos(demo.primaryPhone!),
        })
      )?.id,
    ).toBe(joao);
  });

  it('username de pessoa (p_<id>) vincula pelo id antes do telefone', async () => {
    const joao = 'c0000000-0000-4000-8000-000000000001';
    expect(
      (
        await repo.condutorPorContato({
          username: 'p_c0000000000040008000000000000001',
          telefone: '5566900000000',
        })
      )?.id,
    ).toBe(joao);
  });

  it('WhatsApp único entre usuários ativos (o próprio e o inativo não contam)', async () => {
    const telefone = `55669${String(Date.now()).slice(-8)}`;
    const ativo = `teste-${sufixo()}`;
    await repo.salvarDoLogto({ logtoId: ativo, telefone, papeisLogto: [] });
    await repo.salvarDoLogto({
      logtoId: `teste-${sufixo()}`,
      telefone: '5566900000001',
      papeisLogto: [],
      ativo: false,
    });
    expect(await repo.outroAtivoComTelefone([telefone])).toBe(true);
    expect(await repo.outroAtivoComTelefone([telefone], ativo)).toBe(false);
    expect(await repo.outroAtivoComTelefone(['5566900000001'])).toBe(false);
    expect(await repo.outroAtivoComTelefone([])).toBe(false);
  });
});
