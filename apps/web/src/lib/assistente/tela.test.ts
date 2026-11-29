import { describe, expect, it, vi } from 'vitest';
import { CONVERSA, UUID_CONVERSA, UUID_FILIAL } from './__fixtures__/chat';
import { ApiError } from './api';
import { MSG_LISTA, MSG_NAO_ACHOU, carregarTelaAssistente, nomesDasOpcoes } from './tela';

const opcoes = async () => ({
  empresas: [{ id: 'e1', nome: 'Amazônia' }],
  unidades: [{ id: UUID_FILIAL, nome: 'AM Sinop', cidade: 'Sinop', codigo: null, empresaId: 'e1' }],
  setores: [{ id: 's1', nome: 'Serviços' }],
  travado: false,
});

describe('carregarTelaAssistente', () => {
  it('lista, conversa da URL e nomes do filtro global', async () => {
    const api = {
      listar: vi.fn().mockResolvedValue([]),
      conversa: vi.fn().mockResolvedValue(CONVERSA),
    };
    const t = await carregarTelaAssistente(api, UUID_CONVERSA, opcoes as never);
    expect(t.conversa).toBe(CONVERSA);
    expect(t.erroLista).toBeNull();
    expect(t.erroConversa).toBeNull();
    expect(t.nomes.unidades[UUID_FILIAL]).toBe('AM Sinop');
    expect(api.conversa).toHaveBeenCalledWith(UUID_CONVERSA);
  });

  it('sem conversa na URL não chama a API; id inválido vira "não encontrada"', async () => {
    const api = { listar: vi.fn().mockResolvedValue([]), conversa: vi.fn() };
    expect((await carregarTelaAssistente(api, undefined, opcoes as never)).erroConversa).toBeNull();
    expect((await carregarTelaAssistente(api, 'abc', opcoes as never)).erroConversa).toBe(
      MSG_NAO_ACHOU,
    );
    expect(api.conversa).not.toHaveBeenCalled();
  });

  it('cada falha fica na sua parte', async () => {
    const api = {
      listar: vi.fn().mockRejectedValue(new ApiError(502, 'caiu')),
      conversa: vi.fn().mockRejectedValue(new ApiError(404, 'x')),
    };
    const t = await carregarTelaAssistente(api, UUID_CONVERSA, () => Promise.reject(new Error()));
    expect(t.erroLista).toBe(MSG_LISTA);
    expect(t.erroConversa).toBe(MSG_NAO_ACHOU);
    expect(t.nomes).toEqual({ empresas: {}, unidades: {}, setores: {} });

    api.listar.mockRejectedValue(new ApiError(403, 'Seu perfil não usa o assistente.'));
    api.conversa.mockRejectedValue(new Error('rede'));
    const t2 = await carregarTelaAssistente(api, UUID_CONVERSA, opcoes as never);
    expect(t2.erroLista).toBe('Seu perfil não usa o assistente.');
    expect(t2.erroConversa).toBe('Não deu para abrir esta conversa agora.');
  });
});

describe('nomesDasOpcoes', () => {
  it('sem opções, mapas vazios', () => {
    expect(nomesDasOpcoes(null)).toEqual({ empresas: {}, unidades: {}, setores: {} });
  });
});
