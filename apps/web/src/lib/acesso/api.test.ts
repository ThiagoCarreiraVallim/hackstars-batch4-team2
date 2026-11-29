import { describe, expect, it, vi } from 'vitest';
import { AcessosApi, ApiError } from './api';

const json = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status });

function api(resposta: Response | Error) {
  const http = vi.fn(async () => {
    if (resposta instanceof Error) throw resposta;
    return resposta;
  });
  return { http, api: new AcessosApi('http://api', async () => 'tok', http as never) };
}

describe('AcessosApi', () => {
  it('identificar não manda token e converte login_hint', async () => {
    const { http, api: a } = api(json({ situacao: 'ok', login_hint: 'p_x' }));
    expect(await a.identificar('65999990001')).toEqual({ situacao: 'ok', loginHint: 'p_x' });
    const [url, init] = http.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('http://api/auth/identificar');
    expect((init.headers as Record<string, string>).authorization).toBeUndefined();
    expect(init.body).toBe('{"celular":"65999990001"}');
  });

  it('lista com filtros e token', async () => {
    const item = {
      pessoa_id: 'p1',
      nome: 'João',
      papel: 'condutor',
      departamento: null,
      telefones: ['(65) •••••-0001'],
      situacao: 'ativo',
      ultimo_acesso_em: null,
      voce: false,
    };
    const { http, api: a } = api(json({ itens: [item], total: 1 }));
    const r = await a.listar({ filialId: 'f1', busca: 'jo' });
    expect(r.itens[0]).toMatchObject({ pessoaId: 'p1', ultimoAcessoEm: null });
    const [url, init] = http.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('http://api/acessos?filial_id=f1&busca=jo');
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer tok');
    await api(json({ itens: [], total: 0 })).api.listar();
  });

  it('resetar, me e trocarSenha', async () => {
    const reset = json({
      senha_temporaria: '483920',
      telefones: [],
      fora_da_filial: true,
      conta_criada: false,
      desbloqueio_imediato: false,
    });
    expect((await api(reset).api.resetar('p1')).senhaTemporaria).toBe('483920');
    expect(await api(json([{ id: 'f1', nome: 'Sinop', uf: 'MT' }])).api.filiais()).toEqual([
      { id: 'f1', nome: 'Sinop' },
    ]);
    expect(await api(json({ nome: 'X', trocar_senha: true })).api.me()).toEqual({
      nome: 'X',
      trocarSenha: true,
    });
    const { http, api: a } = api(new Response(null, { status: 204 }));
    await a.trocarSenha('nova-senha-1', 'atual');
    expect((http.mock.calls[0] as unknown as [string, RequestInit])[1].body).toBe(
      '{"nova_senha":"nova-senha-1","senha_atual":"atual"}',
    );
  });

  it('erros viram ApiError com a mensagem da API', async () => {
    await expect(api(json({ message: 'Senha atual incorreta.' }, 422)).api.me()).rejects.toThrow(
      'Senha atual incorreta.',
    );
    await expect(
      api(json({ erros: [{ campo: 'celular', mensagem: 'Celular inválido.' }] }, 400)).api.me(),
    ).rejects.toThrow('Celular inválido.');
    await expect(api(json({ message: ['a', 'b'] }, 400)).api.me()).rejects.toThrow('a b');
    await expect(api(new Response('x', { status: 500 })).api.me()).rejects.toThrow(/500/);
    await expect(api(new Error('rede')).api.me()).rejects.toBeInstanceOf(ApiError);
  });
});
