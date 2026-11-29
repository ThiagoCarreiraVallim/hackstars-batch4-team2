import { describe, expect, it, vi } from 'vitest';
import { AgenteClient, AgenteErro, type Notificacao } from './agente.client';

// Telefones e placas fictícios (dados simulados).
const itens: Notificacao[] = [
  {
    idEvento: 'checklist_lembrete:v1:2026-12-04T21:00:00.000Z:p1',
    tipo: 'checklist_lembrete',
    pessoaId: '00000000-0000-4000-8000-000000000001',
    telefone: '+5566999990001',
    dados: { placa: 'CKS0A01', prazo: '2026-12-04T21:00:00.000Z' },
  },
];

const resposta = (status: number, corpo: unknown) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });

const cliente = (fetch: typeof globalThis.fetch, notificacaoToken = 'segredo') =>
  new AgenteClient({ url: 'http://agente:8000', notificacaoToken, fetch });

describe('agente.client (C1)', () => {
  it('POST /notificacoes com token e corpo em snake_case; devolve as contagens', async () => {
    const fetch = vi.fn().mockResolvedValue(resposta(200, { aceitos: 1, ignorados: 0 }));
    const c = cliente(fetch);
    expect(c.configurado).toBe(true);
    expect(await c.enviarNotificacoes(itens)).toEqual({ aceitos: 1, ignorados: 0 });
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe('http://agente:8000/notificacoes');
    expect(init.method).toBe('POST');
    expect(init.headers).toMatchObject({ 'x-notificacao-token': 'segredo' });
    expect(JSON.parse(init.body)).toEqual({
      itens: [
        {
          id_evento: itens[0]!.idEvento,
          tipo: 'checklist_lembrete',
          pessoa_id: itens[0]!.pessoaId,
          telefone: '+5566999990001',
          dados: { placa: 'CKS0A01', prazo: '2026-12-04T21:00:00.000Z' },
        },
      ],
    });
  });

  it.each([401, 503])('HTTP %i vira 502 sem o corpo da resposta', async (status) => {
    const fetch = vi.fn().mockResolvedValue(resposta(status, { detail: '+5566999990001' }));
    const erro = (await cliente(fetch)
      .enviarNotificacoes(itens)
      .catch((e: unknown) => e)) as AgenteErro;
    expect(erro).toBeInstanceOf(AgenteErro);
    expect(erro.status).toBe(502);
    expect(erro.message).not.toContain('5566');
  });

  it('resposta fora do contrato vira 502', async () => {
    const fetch = vi.fn().mockResolvedValue(resposta(200, { aceitos: 'um' }));
    await expect(cliente(fetch).enviarNotificacoes(itens)).rejects.toMatchObject({
      status: 502,
      message: 'Resposta inválida do agente',
    });
    const semJson = vi.fn().mockResolvedValue(new Response('oi', { status: 200 }));
    await expect(cliente(semJson).enviarNotificacoes(itens)).rejects.toMatchObject({
      status: 502,
    });
  });

  it('agente fora do ar vira 502', async () => {
    const fetch = vi.fn().mockRejectedValue(new TypeError('fetch failed'));
    await expect(cliente(fetch).enviarNotificacoes(itens)).rejects.toMatchObject({
      status: 502,
      message: 'Agente indisponível',
    });
  });

  it('sem token: não configurado e não chama o agente', async () => {
    const fetch = vi.fn();
    const c = cliente(fetch, '');
    expect(c.configurado).toBe(false);
    await expect(c.enviarNotificacoes(itens)).rejects.toMatchObject({ status: 503 });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('POST /resumos (#104) com o mesmo token e o período em snake_case', async () => {
    const fetch = vi.fn().mockResolvedValue(resposta(200, { aceitos: 1, ignorados: 0 }));
    const r = await cliente(fetch).enviarResumos([
      {
        idEvento: 'resumo:semanal_filial:u1:2026-11-23',
        tipo: 'semanal_filial',
        usuarioId: 'u1',
        telefone: '+5566999990004',
        periodo: { de: '2026-11-16', ate: '2026-11-22' },
        anterior: { de: '2026-11-09', ate: '2026-11-15' },
      },
    ]);
    expect(r).toEqual({ aceitos: 1, ignorados: 0 });
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe('http://agente:8000/resumos');
    expect(init.headers).toMatchObject({ 'x-notificacao-token': 'segredo' });
    expect(JSON.parse(init.body)).toEqual({
      itens: [
        {
          id_evento: 'resumo:semanal_filial:u1:2026-11-23',
          tipo: 'semanal_filial',
          usuario_id: 'u1',
          telefone: '+5566999990004',
          periodo: { de: '2026-11-16', ate: '2026-11-22' },
          anterior: { de: '2026-11-09', ate: '2026-11-15' },
        },
      ],
    });
    const recusou = vi.fn().mockResolvedValue(resposta(500, {}));
    await expect(cliente(recusou).enviarResumos([])).rejects.toMatchObject({
      status: 502,
      message: 'Agente recusou os resumos (HTTP 500)',
    });
  });

  it('usa o fetch global quando nenhum é passado', () => {
    expect(new AgenteClient({ url: 'http://agente:8000' }).configurado).toBe(false);
  });
});
