import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MODELO_ID, REGRA_ID, VEICULO_ID, modelo, regra, tanque } from './__fixtures__/respostas';

const api = {
  atualizarRegra: vi.fn(),
  definirTanqueVeiculo: vi.fn(),
  novaVersaoChecklist: vi.fn(),
};
const sessao = vi.fn();
const revalidatePath = vi.fn();
vi.mock('next/cache', () => ({ revalidatePath }));
vi.mock('../sessao', () => ({ obterSessao: () => sessao() }));
vi.mock('./cliente', () => ({ obterConfiguracoesApi: () => api }));

const { salvarChecklistAcao, salvarRegrasAcao, salvarTanqueAcao } = await import('./acoes');
const { ApiError, ConfiguracoesApiError } = await import('./api');

const GESTAO = { papeis: ['gestao_frota'], roles: ['gestao_frota'] };
const FILIAL = { papeis: ['gestor_filial'], roles: ['gestor_filial'] };

function form(dados: Record<string, string>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(dados)) f.set(k, v);
  return f;
}

const REGRAS = {
  regra_id: REGRA_ID,
  hora_inicio: '05:00',
  hora_fim: '21:00',
  intervalo_minimo_min: '120',
  max_por_dia: '3',
  gasolina_min: '9',
  gasolina_max: '13',
  etanol_min: '6',
  etanol_max: '12',
  diesel_min: '5',
  diesel_max: '13',
};

const CORPO = { versao_base: 3, fotos: [], perguntas: [] };

describe('ações de /configuracoes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessao.mockResolvedValue(GESTAO);
  });

  it('salva regras (PATCH) e responde com a versão nova', async () => {
    api.atualizarRegra.mockResolvedValue({ ...regra(), versao: 5 });
    expect(await salvarRegrasAcao({ ok: null }, form(REGRAS))).toEqual({
      ok: true,
      mensagem: 'Regras salvas (versão 5).',
    });
    expect(api.atualizarRegra).toHaveBeenCalledWith(
      REGRA_ID,
      expect.objectContaining({ max_por_dia: 3, hora_inicio: '05:00' }),
    );
    expect(revalidatePath).toHaveBeenCalledWith('/configuracoes');
  });

  it('regras: sem permissão, id inválido, campo errado e erro da API', async () => {
    sessao.mockResolvedValueOnce(FILIAL);
    expect((await salvarRegrasAcao({ ok: null }, form(REGRAS))).mensagem).toBe(
      'Seu perfil não altera as configurações.',
    );
    expect((await salvarRegrasAcao({ ok: null }, form({ ...REGRAS, regra_id: 'x' }))).ok).toBe(
      false,
    );
    const ruim = await salvarRegrasAcao({ ok: null }, form({ ...REGRAS, hora_fim: '9h' }));
    expect(ruim.erros).toEqual({ hora_fim: 'Use HH:MM.' });
    api.atualizarRegra.mockRejectedValueOnce(new ApiError(403, 'Sem permissão.'));
    expect(await salvarRegrasAcao({ ok: null }, form(REGRAS))).toEqual({
      ok: false,
      mensagem: 'Sem permissão.',
    });
    api.atualizarRegra.mockRejectedValueOnce(new Error('inesperado'));
    await expect(salvarRegrasAcao({ ok: null }, form(REGRAS))).rejects.toThrow('inesperado');
    expect(api.atualizarRegra).toHaveBeenCalledTimes(2);
  });

  it('tanque: grava, vazio volta ao modelo; erros', async () => {
    api.definirTanqueVeiculo.mockResolvedValue({
      ...tanque(),
      capacidadeVeiculoL: 60,
      capacidadeEfetivaL: 60,
    });
    expect(await salvarTanqueAcao(VEICULO_ID, '60')).toEqual({
      ok: true,
      capacidadeEfetivaL: 60,
      capacidadeVeiculoL: 60,
    });
    api.definirTanqueVeiculo.mockResolvedValue(tanque());
    await salvarTanqueAcao(VEICULO_ID, '');
    expect(api.definirTanqueVeiculo).toHaveBeenLastCalledWith(VEICULO_ID, null);
    expect(await salvarTanqueAcao(VEICULO_ID, '5')).toMatchObject({ ok: false });
    expect(await salvarTanqueAcao('x', '50')).toEqual({ ok: false, erro: 'Veículo inválido.' });
    api.definirTanqueVeiculo.mockRejectedValueOnce(new ApiError(404, 'Veículo não encontrado.'));
    expect(await salvarTanqueAcao(VEICULO_ID, '50')).toEqual({
      ok: false,
      erro: 'Veículo não encontrado.',
    });
    api.definirTanqueVeiculo.mockRejectedValueOnce(new Error('x'));
    await expect(salvarTanqueAcao(VEICULO_ID, '50')).rejects.toThrow('x');
    sessao.mockResolvedValueOnce(FILIAL);
    expect((await salvarTanqueAcao(VEICULO_ID, '50')).ok).toBe(false);
  });

  it('checklist: nova versão, 409 conflito, 400 com mensagens e corpo inválido', async () => {
    api.novaVersaoChecklist.mockResolvedValue({ ...modelo(), versao: 4 });
    expect(await salvarChecklistAcao(MODELO_ID, CORPO)).toEqual({ ok: true, versao: 4 });
    api.novaVersaoChecklist.mockRejectedValueOnce(
      new ConfiguracoesApiError(
        409,
        'O checklist mudou desde que você abriu. Recarregue a página.',
      ),
    );
    expect(await salvarChecklistAcao(MODELO_ID, CORPO)).toMatchObject({
      ok: false,
      conflito: true,
    });
    api.novaVersaoChecklist.mockRejectedValueOnce(
      new ConfiguracoesApiError(400, 'x', ['Deixe pelo menos uma pergunta ligada.']),
    );
    expect(await salvarChecklistAcao(MODELO_ID, CORPO)).toMatchObject({
      ok: false,
      conflito: false,
      mensagens: ['Deixe pelo menos uma pergunta ligada.'],
    });
    api.novaVersaoChecklist.mockRejectedValueOnce(new ApiError(502, 'fora do ar'));
    expect(await salvarChecklistAcao(MODELO_ID, CORPO)).toMatchObject({ erro: 'fora do ar' });
    api.novaVersaoChecklist.mockRejectedValueOnce(new Error('bug'));
    await expect(salvarChecklistAcao(MODELO_ID, CORPO)).rejects.toThrow('bug');
    expect(await salvarChecklistAcao(MODELO_ID, { ...CORPO, versao_base: 0 })).toMatchObject({
      ok: false,
      erro: 'Não deu para ler as mudanças. Recarregue a página.',
    });
    sessao.mockResolvedValueOnce(FILIAL);
    expect((await salvarChecklistAcao(MODELO_ID, CORPO)).ok).toBe(false);
  });
});
