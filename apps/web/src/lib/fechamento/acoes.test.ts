import { beforeEach, describe, expect, it, vi } from 'vitest';

const post = vi.fn();
const sessao = vi.fn();
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('../sessao', () => ({ obterSessao: () => sessao() }));
vi.mock('../metas/cliente', () => ({ obterIndicadoresApi: () => ({ post }) }));

const { fecharMesAcao, reabrirMesAcao } = await import('./acoes');
const { ApiError } = await import('../metas/api');

const F1 = '7a000000-0000-4000-8000-000000000001';
function form(extra: Record<string, string> = {}) {
  const f = new FormData();
  f.set('mes', '2026-10');
  f.set('filial_id', F1);
  for (const [k, v] of Object.entries(extra)) f.set(k, v);
  return f;
}

describe('ações do fechamento', () => {
  beforeEach(() => {
    post.mockReset().mockResolvedValue({});
    // #127: o gestor de frota fecha; a diretoria reabre
    sessao.mockResolvedValue({ roles: ['gestao_frota'] });
  });

  it('fecha (POST /fechamentos/fechar) com e sem justificativa', async () => {
    expect(await fecharMesAcao({ ok: null }, form())).toMatchObject({ ok: true });
    expect(post).toHaveBeenLastCalledWith(
      '/fechamentos/fechar',
      { mes: '2026-10', filial_id: F1 },
      expect.anything(),
    );
    await fecharMesAcao({ ok: null }, form({ justificativa: 'Fatura chega dia 10' }));
    expect(post).toHaveBeenLastCalledWith(
      '/fechamentos/fechar',
      { mes: '2026-10', filial_id: F1, justificativa: 'Fatura chega dia 10' },
      expect.anything(),
    );
    expect(await fecharMesAcao({ ok: null }, form({ justificativa: 'x' }))).toMatchObject({
      ok: false,
      erros: { justificativa: expect.any(String) },
    });
  });

  it('reabre com motivo (POST /fechamentos/reabrir); permissões por ação', async () => {
    sessao.mockResolvedValue({ roles: ['diretoria'] });
    expect(await reabrirMesAcao({ ok: null }, form({ motivo: 'Nota corrigida' }))).toMatchObject({
      ok: true,
      mensagem: 'Mês reaberto para revisão.',
    });
    expect(post).toHaveBeenLastCalledWith(
      '/fechamentos/reabrir',
      { mes: '2026-10', filial_id: F1, motivo: 'Nota corrigida' },
      expect.anything(),
    );
    expect((await reabrirMesAcao({ ok: null }, form())).erros).toHaveProperty('motivo');
    sessao.mockResolvedValue({ roles: ['gestao_frota'] });
    expect(await reabrirMesAcao({ ok: null }, form({ motivo: 'Nota corrigida' }))).toMatchObject({
      ok: false,
      mensagem: 'Seu perfil não reabre o mês.',
    });
    sessao.mockResolvedValue({ roles: ['diretoria'] });
    expect(await fecharMesAcao({ ok: null }, form())).toMatchObject({
      ok: false,
      mensagem: 'Seu perfil não fecha o mês.',
    });
  });

  it('erro da API vira mensagem; outro erro sobe', async () => {
    post.mockRejectedValueOnce(new ApiError(409, 'O mês já está fechado.'));
    expect(await fecharMesAcao({ ok: null }, form())).toEqual({
      ok: false,
      mensagem: 'O mês já está fechado.',
    });
    post.mockRejectedValueOnce(new Error('rede'));
    await expect(fecharMesAcao({ ok: null }, form())).rejects.toThrow('rede');
  });
});
