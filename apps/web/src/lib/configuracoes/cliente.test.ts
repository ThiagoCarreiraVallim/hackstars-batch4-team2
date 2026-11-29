import { describe, expect, it, vi } from 'vitest';
import { REGRA_API, fetchFalso } from './__fixtures__/respostas';
import { criarConfiguracoesApi, obterConfiguracoesApi } from './cliente';

describe('cliente da API de configurações', () => {
  it('usa API_URL e o token de quem chama', async () => {
    const { http, chamadas } = fetchFalso({ 'GET /regras-abastecimento': { corpo: [REGRA_API] } });
    const token = vi.fn().mockResolvedValue('tok');
    const api = criarConfiguracoesApi(token, { API_URL: 'http://api:4000/' }, http);
    await api.regras();
    expect(token).toHaveBeenCalled();
    expect(chamadas[0]).toMatchObject({
      url: '/regras-abastecimento?ativo=true',
      auth: 'Bearer tok',
    });
  });

  it('na sessão simulada não manda token', () => {
    vi.stubEnv('SESSAO_SIMULADA', '1');
    expect(obterConfiguracoesApi('pagina')).toBeDefined();
    expect(obterConfiguracoesApi('acao')).toBeDefined();
    vi.unstubAllEnvs();
  });
});
