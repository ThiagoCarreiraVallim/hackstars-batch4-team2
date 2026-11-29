import { describe, expect, it, vi } from 'vitest';
import { ApiError, FiliaisPostosApi } from './filiais-postos-api';

const resposta = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });

const POSTO = {
  id: 'p1',
  nome: 'Posto Trevo',
  endereco: null,
  cidade: 'Sinop',
  distancia_km: 2.5,
  selo: 'boa',
  precos: [
    { produto: 'diesel_s10', preco: 6.09, atualizado_em: '2026-11-29T12:00:00Z', origem: 'manual' },
  ],
  simulado: true,
};

describe('FiliaisPostosApi', () => {
  it('lê filiais, empresas e postos em camelCase', async () => {
    const http = vi
      .fn()
      .mockResolvedValueOnce(
        resposta([
          { id: 'f1', empresa_id: null, nome: 'SNP01', cidade: 'Não informada', uf: 'MT' },
        ]),
      )
      .mockResolvedValueOnce(resposta([{ id: 'e1', nome: 'Amazônia', codigo: 'amazonia' }]))
      .mockResolvedValueOnce(resposta([POSTO]));
    const api = new FiliaisPostosApi('http://api', async () => 'tok', http as never);
    expect(await api.filiais()).toEqual([
      { id: 'f1', empresaId: null, nome: 'SNP01', cidade: 'Não informada', uf: 'MT' },
    ]);
    expect(await api.empresas()).toEqual([{ id: 'e1', nome: 'Amazônia' }]);
    const [p] = await api.postos();
    expect(p).toMatchObject({ distanciaKm: 2.5, selo: 'boa' });
    expect(p!.precos[0]).toMatchObject({ produto: 'diesel_s10', origem: 'manual' });
    expect(http.mock.calls[2]![0]).toBe('http://api/postos?limite=500');
    expect(http.mock.calls[0]![1].headers.authorization).toBe('Bearer tok');
  });

  it('PATCH com corpo JSON e erro da API vira ApiError com a mensagem', async () => {
    const http = vi
      .fn()
      .mockResolvedValueOnce(resposta(POSTO))
      .mockResolvedValueOnce(
        resposta({ id: 'f1', empresa_id: 'e1', nome: 'Sinop', cidade: 'Sinop', uf: 'MT' }),
      )
      .mockResolvedValueOnce(
        resposta({ message: 'Dados inválidos.', erros: [{ mensagem: 'Too big' }] }, 400),
      )
      .mockRejectedValueOnce(new Error('rede'));
    const api = new FiliaisPostosApi('http://api', async () => undefined, http as never);
    const corpo = { nome: 'X', endereco: null, distancia_km: null, selo: null, precos: {} };
    await api.corrigirPosto('p1', corpo);
    expect(http.mock.calls[0]![1]).toMatchObject({ method: 'PATCH', body: JSON.stringify(corpo) });
    expect(http.mock.calls[0]![1].headers.authorization).toBeUndefined();
    expect(
      await api.corrigirFilial('f1', { empresa_id: 'e1', nome: 'Sinop', cidade: 'Sinop' }),
    ).toMatchObject({ empresaId: 'e1' });
    await expect(api.filiais()).rejects.toEqual(new ApiError(400, 'Too big'));
    await expect(api.filiais()).rejects.toBeInstanceOf(ApiError);
  });
});
