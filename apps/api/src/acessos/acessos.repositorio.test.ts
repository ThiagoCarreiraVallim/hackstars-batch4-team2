import { afterAll, expect, it } from 'vitest';
import { conectarTeste, describeComBanco, sufixo } from '../__fixtures__/banco';
import { UsuariosRepositorioDrizzle } from '../auth/usuarios.repositorio';
import { AcessosRepositorioDrizzle } from './acessos.repositorio';

// Seed simulado: João (c…0001) tem +5566999990001 como principal.
const JOAO = 'c0000000-0000-4000-8000-000000000001';

describeComBanco('AcessosRepositorioDrizzle (Postgres real)', () => {
  const conexao = conectarTeste();
  const repo = new AcessosRepositorioDrizzle(conexao.db);
  const usuarios = new UsuariosRepositorioDrizzle(conexao.db);
  afterAll(() => conexao.sql.end());

  it('acha a pessoa por qualquer telefone e lista com filtros', async () => {
    const p = await repo.pessoaPorTelefones(['+5566999990001']);
    expect(p?.pessoaId).toBe(JOAO);
    expect(p?.telefones[0]).toBe('+5566999990001');
    expect(await repo.pessoaPorTelefones([])).toBeNull();
    expect((await repo.pessoa(JOAO))?.nome).toBeTruthy();

    const lista = await repo.listar({ papeis: ['condutor'], limite: 5, offset: 0 });
    expect(lista.itens.length).toBeGreaterThan(0);
    expect(lista.itens.every((i) => i.papel === 'condutor')).toBe(true);
    const vazia = await repo.listar({
      filialIds: [],
      incluirPessoaId: JOAO,
      papeis: ['condutor'],
      limite: 5,
      offset: 0,
    });
    expect(vazia.itens.map((i) => i.pessoaId)).toEqual([JOAO]);
  });

  it('marca reset, troca, login e bloqueio na conta', async () => {
    const logtoId = `teste-acesso-${sufixo()}`;
    const u = await usuarios.salvarDoLogto({ logtoId, papeisLogto: [] });
    await repo.marcarReset(logtoId);
    expect((await usuarios.porLogtoId(logtoId))?.trocarSenha).toBe(true);
    const quando = new Date('2026-06-01T12:00:00Z');
    await repo.marcarSenhaTrocada(logtoId, quando);
    expect(await usuarios.porLogtoId(logtoId)).toMatchObject({
      trocarSenha: false,
      senhaTrocadaEm: quando,
    });
    expect(await repo.registrarLogin(logtoId, quando)).toBe(u.id);
    expect(await repo.registrarLogin('nao-existe', quando)).toBeNull();
    expect(await repo.registrarBloqueio('c0000000-0000-4000-8000-0000000000ff', quando)).toBeNull();
  });
});
