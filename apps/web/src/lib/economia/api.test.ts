import { describe, expect, it, vi } from 'vitest';
import { RESPOSTA_ECONOMIA } from './__fixtures__/economia';
import { ApiError, EconomiaApi, economiaSchema } from './api';

const resposta = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });

describe('EconomiaApi', () => {
  it('monta a query, manda o token e converte para camelCase', async () => {
    const http = vi.fn().mockResolvedValue(resposta(RESPOSTA_ECONOMIA));
    const api = new EconomiaApi('http://api', async () => 'tok', http as never);
    const r = await api.obter({
      de: '2031-01',
      ate: '2031-06',
      empresas: ['a', 'b'],
      filialId: 'f',
      departamentoId: 'd',
    });
    const [url, init] = http.mock.calls[0]!;
    expect(url).toBe(
      'http://api/indicadores/economia?de=2031-01&ate=2031-06&empresa=a%2Cb&filial_id=f&departamento=d',
    );
    expect(init.headers.authorization).toBe('Bearer tok');
    expect(r.mesCidade).toBe('2031-05');
    expect(r.kpis.economiaMaxima).toBe(980.75);
    expect(r.porCidade[0]!.postoMaisBarato).toBe('Posto Teste A');
    expect(r.cobertura).toEqual({ comReferencia: 30, total: 40 });
  });

  it('sem token não manda Authorization', async () => {
    const http = vi.fn().mockResolvedValue(resposta(RESPOSTA_ECONOMIA));
    await new EconomiaApi('http://api', async () => undefined, http as never).obter({
      de: '2031-01',
      ate: '2031-01',
    });
    expect(http.mock.calls[0]![1].headers.authorization).toBeUndefined();
  });

  it('erro da API vira ApiError com a mensagem', async () => {
    const http = vi
      .fn()
      .mockResolvedValueOnce(
        resposta({ erros: [{ campo: 'ate', mensagem: 'Período longo.' }] }, 400),
      )
      .mockResolvedValueOnce(resposta({ message: 'Sem permissão.' }, 403))
      .mockResolvedValueOnce(new Response('x', { status: 500 }))
      .mockRejectedValueOnce(new Error('rede'));
    const api = new EconomiaApi('http://api', async () => 't', http as never);
    const f = { de: '2031-01', ate: '2031-01' };
    await expect(api.obter(f)).rejects.toMatchObject({ status: 400, message: 'Período longo.' });
    await expect(api.obter(f)).rejects.toMatchObject({ status: 403, message: 'Sem permissão.' });
    await expect(api.obter(f)).rejects.toMatchObject({ status: 500 });
    await expect(api.obter(f)).rejects.toBeInstanceOf(ApiError);
  });

  it('resposta fora do contrato é recusada (R7)', () => {
    expect(economiaSchema.safeParse({ ...RESPOSTA_ECONOMIA, kpis: {} }).success).toBe(false);
  });
});
