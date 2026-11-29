import { describe, expect, it, vi } from 'vitest';
import { sessaoSimulada } from '../sessao';
import { ApiError, type ImportacaoApi } from './api';
import { disposicaoAnexo, responderModelo } from './modelo';

const gestao = sessaoSimulada('gestao_frota', {});
const api = (modelo: ImportacaoApi['modelo']) => () => ({ modelo }) as unknown as ImportacaoApi;

describe('responderModelo', () => {
  it('repassa o arquivo da API como anexo', async () => {
    const modelo = vi.fn().mockResolvedValue({
      nomeArquivo: 'modelo-base-pessoas.xlsx',
      tipo: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      conteudo: new Uint8Array([80, 75]),
    });
    const r = await responderModelo('planilha_pessoas', gestao, api(modelo));
    expect(modelo).toHaveBeenCalledWith('planilha_pessoas');
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toMatch(/spreadsheetml/);
    expect(r.headers.get('content-disposition')).toBe(
      'attachment; filename="modelo-base-pessoas.xlsx"; filename*=UTF-8\'\'modelo-base-pessoas.xlsx',
    );
    expect(new Uint8Array(await r.arrayBuffer())).toEqual(new Uint8Array([80, 75]));
  });

  it('401 sem sessão, 403 sem escopo e 404 de fonte desconhecida, sem chamar a API', async () => {
    const modelo = vi.fn();
    expect((await responderModelo('planilha_frota', null, api(modelo))).status).toBe(401);
    const negado = await responderModelo(
      'planilha_frota',
      sessaoSimulada('diretoria', {}),
      api(modelo),
    );
    expect(negado.status).toBe(403);
    expect(await negado.json()).toEqual({ erro: 'Seu perfil não importa arquivos.' });
    expect((await responderModelo('prime', gestao, api(modelo))).status).toBe(404);
    expect(modelo).not.toHaveBeenCalled();
  });

  it('TI (integracoes:gerir) também baixa', async () => {
    const modelo = vi
      .fn()
      .mockResolvedValue({ nomeArquivo: 'm.csv', tipo: 'text/csv', conteudo: new Uint8Array() });
    expect(
      (await responderModelo('planilha_unidades', sessaoSimulada('admin_ti', {}), api(modelo)))
        .status,
    ).toBe(200);
  });

  it('erro da API mantém status e mensagem; erro inesperado vira 500', async () => {
    const r = await responderModelo(
      'planilha_frota',
      gestao,
      api(vi.fn().mockRejectedValue(new ApiError(502, 'API fora do ar'))),
    );
    expect(r.status).toBe(502);
    expect(await r.json()).toEqual({ erro: 'API fora do ar' });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const bug = await responderModelo(
      'planilha_frota',
      gestao,
      api(vi.fn().mockRejectedValue(new Error('bug'))),
    );
    expect(bug.status).toBe(500);
  });

  it('disposicaoAnexo troca caracteres fora do ASCII no filename simples', () => {
    expect(disposicaoAnexo('modelo ç.xlsx')).toBe(
      'attachment; filename="modelo_c_.xlsx"; filename*=UTF-8\'\'modelo%20%C3%A7.xlsx',
    );
    expect(disposicaoAnexo('')).toBe('attachment; filename="modelo"; filename*=UTF-8\'\'');
  });
});
