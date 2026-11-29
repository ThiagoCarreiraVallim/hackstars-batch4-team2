import { beforeEach, describe, expect, it, vi } from 'vitest';

const post = vi.fn();
const sessao = vi.fn();
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('../sessao', () => ({ obterSessao: () => sessao() }));
vi.mock('../metas/cliente', () => ({ obterIndicadoresApi: () => ({ post }) }));

const { aprovarConciliacaoAcao } = await import('./acoes');
const { ApiError } = await import('../metas/api');

const V1 = 'c1000000-0000-4000-8000-000000000001';
function form(justificativa = 'Rastreador em manutenção') {
  const f = new FormData();
  f.set('veiculo_id', V1);
  f.set('mes', '2026-11');
  f.set('tolerancia_pct', '10');
  f.set('justificativa', justificativa);
  return f;
}

describe('aprovarConciliacaoAcao', () => {
  beforeEach(() => {
    post.mockReset();
    sessao.mockResolvedValue({ roles: ['gestao_frota'] });
  });

  it('aprova (POST /conciliacao/aprovacoes) com o corpo em snake_case', async () => {
    post.mockResolvedValue({});
    expect(await aprovarConciliacaoAcao({ ok: null }, form())).toMatchObject({ ok: true });
    expect(post).toHaveBeenCalledWith(
      '/conciliacao/aprovacoes',
      {
        veiculo_id: V1,
        mes: '2026-11',
        justificativa: 'Rastreador em manutenção',
        tolerancia_pct: 10,
      },
      expect.anything(),
    );
  });

  it('sem permissão, campo inválido e erro da API', async () => {
    sessao.mockResolvedValueOnce({ roles: ['gestor_filial'] });
    expect(await aprovarConciliacaoAcao({ ok: null }, form())).toMatchObject({
      ok: false,
      mensagem: 'Seu perfil não aprova desvios de km.',
    });
    const invalido = await aprovarConciliacaoAcao({ ok: null }, form('x'));
    expect(invalido.erros).toHaveProperty('justificativa');
    expect(post).not.toHaveBeenCalled();
    post.mockRejectedValueOnce(new ApiError(409, 'Não há desvio.'));
    expect(await aprovarConciliacaoAcao({ ok: null }, form())).toEqual({
      ok: false,
      mensagem: 'Não há desvio.',
    });
    post.mockRejectedValueOnce(new Error('rede'));
    await expect(aprovarConciliacaoAcao({ ok: null }, form())).rejects.toThrow('rede');
  });
});
