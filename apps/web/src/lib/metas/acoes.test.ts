import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PADRAO } from './formulario';

const put = vi.fn();
const sessao = vi.fn();
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('../sessao', () => ({ obterSessao: () => sessao() }));
vi.mock('./cliente', () => ({ obterIndicadoresApi: () => ({ put }) }));

const { salvarMetasAcao } = await import('./acoes');
const { ApiError } = await import('./api');

function form() {
  const f = new FormData();
  f.set('filial', 'todas');
  f.set('vale_a_partir', '2026-12');
  f.set('linhas', PADRAO);
  f.set(`${PADRAO}.combustivel`, '300');
  f.set(`${PADRAO}.manutencao`, '1500');
  f.set(`${PADRAO}.custo_km`, '1,2');
  f.set(`${PADRAO}.checklist`, '90');
  return f;
}

describe('salvarMetasAcao', () => {
  beforeEach(() => {
    put.mockReset();
    sessao.mockResolvedValue({ papeis: ['gestao_frota'], roles: ['gestao_frota'] });
  });

  it('gestão de frota salva (PUT /metas) e recebe "Metas salvas."', async () => {
    put.mockResolvedValue({});
    expect(await salvarMetasAcao({ ok: null }, form())).toEqual({
      ok: true,
      mensagem: 'Metas salvas.',
    });
    expect(put).toHaveBeenCalledWith(
      '/metas',
      expect.objectContaining({ filial_id: null, combustivel_litros_mes: 300 }),
      expect.anything(),
    );
  });

  it('sem veiculos:editar não salva; campo inválido e erro da API voltam na tela', async () => {
    sessao.mockResolvedValue({ papeis: ['gestor_filial'], roles: ['gestor_filial'] });
    expect((await salvarMetasAcao({ ok: null }, form())).mensagem).toBe(
      'Seu perfil não pode editar metas.',
    );
    sessao.mockResolvedValue({ papeis: ['gestao_frota'], roles: ['gestao_frota'] });
    const ruim = form();
    ruim.set(`${PADRAO}.combustivel`, '0');
    expect((await salvarMetasAcao({ ok: null }, ruim)).erros).toHaveProperty(
      `${PADRAO}.combustivel`,
    );
    put.mockRejectedValue(new ApiError(409, 'Conflito.'));
    expect(await salvarMetasAcao({ ok: null }, form())).toEqual({
      ok: false,
      mensagem: 'Conflito.',
    });
    put.mockRejectedValue(new Error('inesperado'));
    await expect(salvarMetasAcao({ ok: null }, form())).rejects.toThrow('inesperado');
    expect(put).toHaveBeenCalled();
  });
});
