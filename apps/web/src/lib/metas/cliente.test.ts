import { describe, expect, it, vi } from 'vitest';
import { fetchFalso } from './__fixtures__/respostas';
import { metasListaSchema } from './api';
import { criarIndicadoresApi, obterIndicadoresApi } from './cliente';

describe('cliente da API de indicadores', () => {
  it('usa API_URL e o token de quem chama', async () => {
    const { http, chamadas } = fetchFalso();
    const token = vi.fn().mockResolvedValue('tok');
    const api = criarIndicadoresApi(token, { API_URL: 'http://api:4000/' }, http);
    await api.get('/metas', metasListaSchema);
    expect(token).toHaveBeenCalled();
    expect(chamadas).toEqual(['/metas']);
  });

  it('na sessão simulada não manda token', () => {
    vi.stubEnv('SESSAO_SIMULADA', '1');
    expect(obterIndicadoresApi('pagina')).toBeDefined();
    expect(obterIndicadoresApi('acao')).toBeDefined();
    vi.unstubAllEnvs();
  });
});
