import { afterEach, describe, expect, it, vi } from 'vitest';

const redirect = vi.fn(() => {
  throw new Error('NEXT_REDIRECT');
});
const api = { identificar: vi.fn(), trocarSenha: vi.fn(), resetar: vi.fn() };
const sessao = vi.fn();
vi.mock('next/navigation', () => ({ redirect }));
vi.mock('./cliente', () => ({ obterAcessosApi: () => api }));
vi.mock('../sessao', () => ({ obterSessao: () => sessao() }));

const { entrarComCelular, resetarSenha, trocarSenha } = await import('./acoes');
const { ApiError } = await import('./api');

const form = (campos: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(campos)) f.set(k, v);
  return f;
};
const inicial = { ok: null };

describe('entrarComCelular', () => {
  afterEach(() => vi.clearAllMocks());

  it('celular curto não chama a API', async () => {
    expect(await entrarComCelular(inicial, form({ celular: '9999' }))).toEqual({
      ok: false,
      mensagem: 'Digite o celular com DDD.',
    });
    expect(api.identificar).not.toHaveBeenCalled();
  });

  it('ok redireciona para /login com o código', async () => {
    api.identificar.mockResolvedValue({ situacao: 'ok', loginHint: 'p_x' });
    await expect(entrarComCelular(inicial, form({ celular: '65999990001' }))).rejects.toThrow(
      'NEXT_REDIRECT',
    );
    expect(redirect).toHaveBeenCalledWith('/login?hint=p_x');
  });

  it('situação e erro da API viram mensagem', async () => {
    api.identificar.mockResolvedValueOnce({ situacao: 'inativo' });
    expect((await entrarComCelular(inicial, form({ celular: '65999990001' }))).mensagem).toBe(
      'Cadastro inativo. Procure o gestor de frota.',
    );
    api.identificar.mockRejectedValueOnce(new ApiError(429, 'Muitas tentativas.'));
    expect((await entrarComCelular(inicial, form({ celular: '65999990001' }))).mensagem).toBe(
      'Muitas tentativas.',
    );
    api.identificar.mockRejectedValueOnce(new Error('x'));
    expect((await entrarComCelular(inicial, form({ celular: '65999990001' }))).mensagem).toMatch(
      /Tente de novo/,
    );
  });
});

describe('trocarSenha', () => {
  afterEach(() => vi.clearAllMocks());

  it('confere a repetição, chama a API e volta à raiz', async () => {
    expect(
      (await trocarSenha(inicial, form({ nova_senha: 'senha-boa-1', repetir_senha: 'outra' })))
        .mensagem,
    ).toBe('As duas senhas não são iguais.');
    await expect(
      trocarSenha(inicial, form({ nova_senha: 'senha-boa-1', repetir_senha: 'senha-boa-1' })),
    ).rejects.toThrow('NEXT_REDIRECT');
    expect(api.trocarSenha).toHaveBeenCalledWith('senha-boa-1');
    expect(redirect).toHaveBeenCalledWith('/');
  });

  it('erro da API volta como mensagem', async () => {
    api.trocarSenha.mockRejectedValueOnce(new ApiError(422, 'Escolha uma senha diferente.'));
    expect(
      (await trocarSenha(inicial, form({ nova_senha: '48392011', repetir_senha: '48392011' })))
        .mensagem,
    ).toBe('Escolha uma senha diferente.');
  });
});

describe('resetarSenha', () => {
  afterEach(() => vi.clearAllMocks());

  it('confere o escopo no servidor antes de chamar a API', async () => {
    sessao.mockResolvedValue({ roles: ['condutor'] });
    expect(await resetarSenha('p1')).toEqual({
      ok: false,
      mensagem: 'Seu perfil não pode resetar senhas.',
    });
    expect(api.resetar).not.toHaveBeenCalled();
  });

  it('devolve o resultado ou a mensagem de erro', async () => {
    sessao.mockResolvedValue({ roles: ['gestor_filial'] });
    api.resetar.mockResolvedValueOnce({ senhaTemporaria: '483920' });
    expect(await resetarSenha('p1')).toEqual({
      ok: true,
      resultado: { senhaTemporaria: '483920' },
    });
    api.resetar.mockRejectedValueOnce(new ApiError(403, 'Esta pessoa não é da sua área.'));
    expect(await resetarSenha('p2')).toEqual({
      ok: false,
      mensagem: 'Esta pessoa não é da sua área.',
    });
  });
});
