import { describe, expect, it, vi } from 'vitest';
import { filial, importacao } from './__fixtures__/respostas';
import { ApiError, type ImportacaoApi } from './api';
import { HISTORICO_MAX, carregarImportacao } from './pagina';

function api(over: Partial<Record<keyof ImportacaoApi, unknown>> = {}) {
  return {
    listar: vi.fn(async ({ fonte }: { fonte?: string } = {}) =>
      fonte === 'prime' ? [{ ...importacao, fonte: 'prime' }] : fonte ? [] : [importacao],
    ),
    empresas: vi.fn(async () => []),
    filiais: vi.fn(async () => [filial]),
    ...over,
  } as unknown as ImportacaoApi & { listar: ReturnType<typeof vi.fn> };
}

describe('carregarImportacao', () => {
  it('última de cada fonte, histórico e filiais', async () => {
    const a = api();
    const d = await carregarImportacao(a);
    expect(d.erro).toBeNull();
    expect(d.ultimas.prime?.fonte).toBe('prime');
    expect(d.ultimas.planilha_pessoas).toBeNull();
    expect(d.historico).toEqual([importacao]);
    expect(d.filiais).toEqual([filial]);
    expect(a.listar).toHaveBeenCalledWith({ limite: HISTORICO_MAX });
    expect(a.listar).toHaveBeenCalledWith({ fonte: 'prime', limite: 1 });
    expect(a.listar).toHaveBeenCalledWith({ fonte: 'planilha_unidades', limite: 1 });
  });

  it('erro da API vira mensagem, não exceção', async () => {
    const d = await carregarImportacao(
      api({ listar: vi.fn().mockRejectedValue(new ApiError(502, 'API fora do ar')) }),
    );
    expect(d.erro).toBe('API fora do ar');
    expect(d.filiais).toEqual([filial]);
    const outro = await carregarImportacao(
      api({ listar: vi.fn().mockRejectedValue(new Error('x')) }),
    );
    expect(outro.erro).toBe('Não foi possível carregar as importações.');
  });

  it('falha só nas filiais não derruba a página', async () => {
    const d = await carregarImportacao(
      api({ filiais: vi.fn().mockRejectedValue(new ApiError(403, 'Sem acesso às filiais.')) }),
    );
    expect(d.erro).toBeNull();
    expect(d.erroEstrutura).toBe('Sem acesso às filiais.');
    const outro = await carregarImportacao(
      api({ empresas: vi.fn().mockRejectedValue(new Error('x')) }),
    );
    expect(outro.erroEstrutura).toBe('Não foi possível carregar as filiais.');
  });
});
