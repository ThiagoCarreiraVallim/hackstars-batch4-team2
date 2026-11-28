import { describe, expect, it, vi } from 'vitest';
import { AgenteClient } from './agente.client';
import { HttpError } from './errors';

const condutores = [
  {
    telefone: '5566999990001',
    placa: 'RQX1A23',
    ultimoChecklistEm: new Date('2026-11-20T15:00:00Z'),
  },
  { telefone: '5566999990002', placa: 'SBR2C34', ultimoChecklistEm: null },
];

const resposta = (status: number, corpo: unknown) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });

const cliente = (fetch: typeof globalThis.fetch, lembreteToken = 'segredo') =>
  new AgenteClient({ url: 'http://agente:8000', lembreteToken, fetch });

describe('agente.client', () => {
  it('envia token e corpo em snake_case e devolve as contagens', async () => {
    const fetch = vi.fn().mockResolvedValue(resposta(202, { aceitos: 2, ignorados: 0 }));
    const r = await cliente(fetch).enviarLembretesChecklist('2026-11-23', condutores);
    expect(r).toEqual({ aceitos: 2, ignorados: 0 });
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe('http://agente:8000/lembretes/checklist');
    expect(init.method).toBe('POST');
    expect(init.headers).toMatchObject({ 'x-lembrete-token': 'segredo' });
    expect(JSON.parse(init.body)).toEqual({
      semana_inicio: '2026-11-23',
      condutores: [
        {
          telefone: '5566999990001',
          placa: 'RQX1A23',
          ultimo_checklist_em: '2026-11-20T15:00:00.000Z',
        },
        { telefone: '5566999990002', placa: 'SBR2C34', ultimo_checklist_em: null },
      ],
    });
  });

  it.each([401, 503])('HTTP %i vira 502 sem o corpo da resposta', async (status) => {
    const fetch = vi.fn().mockResolvedValue(resposta(status, { detail: '5566999990001' }));
    const p = cliente(fetch).enviarLembretesChecklist('2026-11-23', condutores);
    const erro = (await p.catch((e: unknown) => e)) as HttpError;
    expect(erro).toBeInstanceOf(HttpError);
    expect(erro.status).toBe(502);
    expect(erro.message).not.toContain('5566');
  });

  it('resposta fora do contrato vira 502', async () => {
    const fetch = vi.fn().mockResolvedValue(resposta(202, { aceitos: 'dois' }));
    await expect(
      cliente(fetch).enviarLembretesChecklist('2026-11-23', condutores),
    ).rejects.toMatchObject({ status: 502, message: 'Resposta inválida do agente' });
  });

  it('agente fora do ar vira 502', async () => {
    const fetch = vi.fn().mockRejectedValue(new TypeError('fetch failed'));
    await expect(
      cliente(fetch).enviarLembretesChecklist('2026-11-23', condutores),
    ).rejects.toMatchObject({ status: 502, message: 'Agente indisponível' });
  });

  it('sem token não chama o agente', async () => {
    const fetch = vi.fn();
    const p = cliente(fetch, '').enviarLembretesChecklist('2026-11-23', condutores);
    await expect(p).rejects.toBeInstanceOf(HttpError);
    await expect(p).rejects.toMatchObject({ status: 503 });
    expect(fetch).not.toHaveBeenCalled();
  });
});
