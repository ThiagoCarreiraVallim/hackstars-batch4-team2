import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as ApiModulo from './api';

const api = {
  validacao: vi.fn(),
  enviarFoto: vi.fn().mockResolvedValue({ id: 'f', posicao: 'frente' }),
  corrigirKm: vi.fn().mockResolvedValue({ id: 'x', km: 1, fonte: 'ia' }),
};
vi.mock('./api', async (original) => ({
  ...(await original<typeof ApiModulo>()),
  obterChecklistApi: () => api,
}));
vi.mock('../../sessao', () => ({ obterSessao: async () => ({ roles: ['condutor'] }) }));

const { acaoEscolherKm, acaoRefazerFoto, acaoValidacao } = await import('./acoes');
const ID = '22222222-2222-4222-8222-222222222222';

describe('Server Actions do checklist', () => {
  beforeEach(() => vi.clearAllMocks());

  it('validação: 404 vira pendente; erro vira ok:false', async () => {
    api.validacao.mockResolvedValueOnce(null);
    const r = await acaoValidacao(ID, ['frente']);
    expect(r.ok && r.validacao.fotos[0]!.situacao).toBe('pendente');
    api.validacao.mockRejectedValueOnce(new Error('rede'));
    expect(await acaoValidacao(ID, ['frente'])).toEqual({ ok: false });
  });

  it('km e refazer foto usam a sessão do servidor', async () => {
    expect(await acaoEscolherKm(ID, 100, 'condutor')).toEqual({ ok: true });
    expect(api.corrigirKm).toHaveBeenCalledWith(ID, 100, 'condutor');
    const f = new FormData();
    expect(await acaoRefazerFoto(f)).toMatchObject({ ok: false, mensagem: 'Envio inválido.' });
  });
});
