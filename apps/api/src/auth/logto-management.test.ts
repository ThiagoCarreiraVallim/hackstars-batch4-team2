import { describe, expect, it, vi } from 'vitest';
import { configTeste } from '../__fixtures__/config';
import { LogtoManagement } from './logto-management';

const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });

const comM2M = () =>
  configTeste({
    LOGTO_M2M_APP_ID: 'app',
    LOGTO_M2M_APP_SECRET: 'segredo',
    LOGTO_ENDPOINT_INTERNO: 'http://logto:3001',
  });

describe('LogtoManagement', () => {
  it('sem credenciais não está configurado', async () => {
    const m = new LogtoManagement(configTeste(), vi.fn());
    expect(m.configurado).toBe(false);
    await expect(m.listarUsuarios()).rejects.toThrow(/M2M/);
  });

  it('pega o token uma vez, pagina usuários e lê papéis', async () => {
    const pagina1 = Array.from({ length: 100 }, (_, i) => ({ id: `u${i}` }));
    const fetchFn = vi.fn(async (url: string | URL | Request) => {
      const u = String(url);
      if (u.endsWith('/oidc/token')) return json({ access_token: 'tk', expires_in: 3600 });
      if (u.includes('page=1')) return json(pagina1);
      if (u.includes('page=2')) return json([{ id: 'u100' }]);
      if (u.endsWith('/users/u1/roles')) return json([{ name: 'gestao_frota' }]);
      return json({}, 404);
    });
    const m = new LogtoManagement(comM2M(), fetchFn as typeof fetch);

    expect(await m.listarUsuarios()).toHaveLength(101);
    expect(await m.papeisDoUsuario('u1')).toEqual(['gestao_frota']);
    const chamadasToken = fetchFn.mock.calls.filter(([u]) => String(u).endsWith('/oidc/token'));
    expect(chamadasToken).toHaveLength(1);
    expect(String(fetchFn.mock.calls[0]![0])).toBe('http://logto:3001/oidc/token');
  });

  it('propaga erro HTTP', async () => {
    const fetchFn = vi.fn(async (url: string | URL | Request) =>
      String(url).endsWith('/oidc/token') ? json({ access_token: 'tk' }) : json({}, 500),
    );
    const m = new LogtoManagement(comM2M(), fetchFn as typeof fetch);
    await expect(m.usuario('x')).rejects.toThrow(/500/);
  });

  it('token recusado', async () => {
    const m = new LogtoManagement(comM2M(), vi.fn(async () => json({}, 401)) as typeof fetch);
    await expect(m.usuario('x')).rejects.toThrow(/401/);
  });
});

/** Fetch falso: responde o token e grava as demais chamadas; `resposta` decide o resto. */
function logtoFalso(resposta: (metodo: string, url: URL) => Response = () => json({})) {
  const chamadas: { metodo: string; url: URL; corpo: unknown }[] = [];
  const fetchFn = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const u = new URL(String(url));
    if (u.pathname === '/oidc/token') return json({ access_token: 'tk', expires_in: 3600 });
    const metodo = init?.method ?? 'GET';
    const corpo = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
    chamadas.push({ metodo, url: u, corpo });
    return resposta(metodo, u);
  });
  return { m: new LogtoManagement(comM2M(), fetchFn as typeof fetch), chamadas };
}

describe('LogtoManagement (gestão de usuários)', () => {
  it('busca uma página com trecho e lê o total do cabeçalho', async () => {
    const { m, chamadas } = logtoFalso(
      () =>
        new Response(JSON.stringify([{ id: 'u1' }]), {
          headers: { 'total-number': '42' },
        }),
    );
    expect(await m.buscarUsuarios({ busca: 'ana', pagina: 2, porPagina: 20 })).toEqual({
      usuarios: [{ id: 'u1' }],
      total: 42,
    });
    const { url } = chamadas[0]!;
    expect(url.pathname).toBe('/api/users');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      page: '2',
      page_size: '20',
      search: '%ana%',
    });
  });

  it('sem cabeçalho de total usa o tamanho da página e não manda search vazio', async () => {
    const { m, chamadas } = logtoFalso(() => json([{ id: 'a' }, { id: 'b' }]));
    expect((await m.buscarUsuarios({ pagina: 1, porPagina: 20 })).total).toBe(2);
    expect(chamadas[0]!.url.searchParams.has('search')).toBe(false);
  });

  it('cria, altera, troca senha, suspende, exclui e mexe em papéis', async () => {
    const { m, chamadas } = logtoFalso((metodo) =>
      metodo === 'DELETE' ? new Response(null, { status: 204 }) : json({ id: 'u 1' }),
    );
    expect(
      await m.criarUsuario({ username: 'ana', name: 'Ana', password: 'senha-forte-1' }),
    ).toEqual({ id: 'u 1' });
    await m.alterarUsuario('u 1', { name: 'Ana B', primaryEmail: null });
    await m.alterarSenha('u 1', 'outra-senha-1');
    await m.definirSuspensao('u 1', true);
    await m.atribuirPapeis('u 1', ['r1']);
    await m.removerPapel('u 1', 'r2');
    await m.excluirUsuario('u 1');
    await m.catalogoDePapeis();

    expect(chamadas.map((c) => `${c.metodo} ${c.url.pathname}${c.url.search}`)).toEqual([
      'POST /api/users',
      'PATCH /api/users/u%201',
      'PATCH /api/users/u%201/password',
      'PATCH /api/users/u%201/is-suspended',
      'POST /api/users/u%201/roles',
      'DELETE /api/users/u%201/roles/r2',
      'DELETE /api/users/u%201',
      'GET /api/roles?page_size=100',
    ]);
    expect(chamadas.map((c) => c.corpo)).toEqual([
      { username: 'ana', name: 'Ana', password: 'senha-forte-1' },
      { name: 'Ana B', primaryEmail: null },
      { password: 'outra-senha-1' },
      { isSuspended: true },
      { roleIds: ['r1'] },
      undefined,
      undefined,
      undefined,
    ]);
  });

  it('traduz os erros do Logto em status HTTP', async () => {
    const status = async (resposta: Response) => {
      const { m } = logtoFalso(() => resposta);
      const erro = await m
        .criarUsuario({ username: 'a', name: 'A', password: 'x' })
        .catch((e) => e);
      return [erro.getStatus(), erro.message];
    };
    expect(await status(json({}, 404))).toEqual([404, 'Usuário não encontrado.']);
    expect(await status(json({ code: 'user.username_already_in_use' }, 422))).toEqual([
      409,
      'Nome de usuário já em uso.',
    ]);
    expect(await status(json({ code: 'user.email_already_in_use' }, 422))).toEqual([
      409,
      'E-mail já em uso.',
    ]);
    expect(await status(json({ code: 'user.phone_already_in_use' }, 422))).toEqual([
      409,
      'Este WhatsApp já é de outro usuário.',
    ]);
    expect((await status(json({ code: 'user.password_policy_violation' }, 422)))[0]).toBe(422);
    expect(await status(json({ message: 'campo x' }, 400))).toEqual([
      422,
      'Logto recusou os dados: campo x.',
    ]);
    expect((await status(new Response('?', { status: 503 })))[0]).toBe(502);
  });

  it('Logto fora do ar vira 502 e sem M2M vira 503', async () => {
    const fora = new LogtoManagement(
      comM2M(),
      vi.fn().mockRejectedValue(new Error('ECONNREFUSED')) as unknown as typeof fetch,
    );
    await expect(fora.excluirUsuario('x')).rejects.toMatchObject({ status: 502 });
    const semM2M = new LogtoManagement(configTeste(), vi.fn());
    await expect(semM2M.excluirUsuario('x')).rejects.toMatchObject({ status: 503 });
  });
});

describe('LogtoManagement (senha e sentinel, #56)', () => {
  it('verificarSenha: 204 confere, 422 não confere, outro status é erro', async () => {
    const respostas = [new Response(null, { status: 204 }), json({}, 422), json({}, 500)];
    const { m, chamadas } = logtoFalso(() => respostas.shift()!);
    expect(await m.verificarSenha('u1', 'x')).toBe(true);
    expect(await m.verificarSenha('u1', 'x')).toBe(false);
    await expect(m.verificarSenha('u1', 'x')).rejects.toMatchObject({ status: 502 });
    expect(chamadas[0]).toMatchObject({ metodo: 'POST', corpo: { password: 'x' } });
    expect(chamadas[0]!.url.pathname).toBe('/api/users/u1/password/verify');
  });

  it('checarPoliticaSenha devolve os códigos recusados', async () => {
    const respostas = [
      json({ result: true }),
      json({ result: false, issues: [{ code: 'password_rejected.pwned' }] }),
      json({ data: { issues: [{ code: 'password_rejected.too_short' }] } }, 400),
    ];
    const { m, chamadas } = logtoFalso(() => respostas.shift()!);
    expect(await m.checarPoliticaSenha('boa', 'u1')).toEqual({ ok: true, codigos: [] });
    expect(await m.checarPoliticaSenha('fraca')).toEqual({
      ok: false,
      codigos: ['password_rejected.pwned'],
    });
    expect((await m.checarPoliticaSenha('a')).codigos).toEqual(['password_rejected.too_short']);
    expect(chamadas[0]!.corpo).toEqual({ password: 'boa', userId: 'u1' });
  });

  it('desbloquear: true no sucesso, false sem o endpoint', async () => {
    const respostas = [new Response(null, { status: 204 }), json({}, 404), json({}, 500)];
    const { m, chamadas } = logtoFalso(() => respostas.shift()!);
    expect(await m.desbloquear('p_x')).toBe(true);
    expect(await m.desbloquear('p_x')).toBe(false);
    await expect(m.desbloquear('p_x')).rejects.toMatchObject({ status: 502 });
    expect(chamadas[0]).toMatchObject({
      metodo: 'POST',
      corpo: { targetType: 'User', targets: ['p_x'] },
    });
  });
});
