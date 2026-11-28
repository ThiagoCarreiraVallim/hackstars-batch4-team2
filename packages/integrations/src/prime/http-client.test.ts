import { describe, expect, it, vi } from 'vitest';
import { HttpPrimeClient, PrimeApiError } from './http-client';

const status = {
  placa: 'ABC1D23',
  bloqueado: true,
  motivo: 'checklist',
  atualizadoEm: '2026-01-10T12:00:00Z',
};

function fakeFetch(body: unknown, init: { status?: number } = {}) {
  return vi.fn(async () => new Response(JSON.stringify(body), { status: init.status ?? 200 }));
}

function client(fetchImpl: typeof fetch) {
  return new HttpPrimeClient({ baseUrl: 'http://prime.test/', token: 't0k3n', fetch: fetchImpl });
}

describe('HttpPrimeClient', () => {
  it('lista abastecimentos com filtro e token', async () => {
    const fetchImpl = fakeFetch({
      dados: [
        {
          id: 'a1',
          placa: 'ABC1D23',
          dataHora: '2026-01-05T10:00:00Z',
          litros: 40.5,
          valorTotal: 250.3,
          hodometroKm: 10500,
          posto: 'Posto Sinop',
          combustivel: 'diesel_s10',
        },
      ],
    });
    const lista = await client(fetchImpl).listarAbastecimentos({
      desde: new Date('2026-01-01T00:00:00Z'),
      ate: new Date('2026-01-31T00:00:00Z'),
      placa: 'ABC1D23',
    });

    expect(lista[0]?.dataHora).toEqual(new Date('2026-01-05T10:00:00Z'));
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(
      'http://prime.test/v1/abastecimentos?desde=2026-01-01T00%3A00%3A00.000Z&ate=2026-01-31T00%3A00%3A00.000Z&placa=ABC1D23',
    );
    expect(init.headers).toMatchObject({ authorization: 'Bearer t0k3n' });
  });

  it('bloqueia, consulta e libera', async () => {
    const fetchImpl = fakeFetch(status);
    const prime = client(fetchImpl);
    await prime.bloquearAbastecimento('ABC1D23', 'checklist');
    await prime.consultarBloqueio('ABC1D23');
    await prime.liberarAbastecimento('ABC1D23');

    const calls = fetchImpl.mock.calls as unknown as [string, RequestInit][];
    expect(calls.map(([url, init]) => `${init.method} ${url}`)).toEqual([
      'PUT http://prime.test/v1/veiculos/ABC1D23/bloqueio',
      'GET http://prime.test/v1/veiculos/ABC1D23/bloqueio',
      'DELETE http://prime.test/v1/veiculos/ABC1D23/bloqueio',
    ]);
    expect(calls[0]?.[1].body).toBe(JSON.stringify({ motivo: 'checklist' }));
  });

  it('lança PrimeApiError com status em resposta não-2xx', async () => {
    await expect(
      client(fakeFetch({}, { status: 503 })).consultarBloqueio('ABC1D23'),
    ).rejects.toMatchObject({
      name: 'PrimeApiError',
      status: 503,
    });
  });

  it('rejeita resposta fora do contrato (R7)', async () => {
    await expect(
      client(fakeFetch({ placa: 1 })).consultarBloqueio('ABC1D23'),
    ).rejects.toBeInstanceOf(PrimeApiError);
  });

  it('converte falha de rede em PrimeApiError', async () => {
    const offline = vi.fn(async () => {
      throw new TypeError('fetch failed');
    });
    await expect(client(offline).consultarBloqueio('ABC1D23')).rejects.toMatchObject({
      status: null,
    });
  });
});
