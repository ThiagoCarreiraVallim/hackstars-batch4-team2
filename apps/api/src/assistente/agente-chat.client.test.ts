import { describe, expect, it, vi } from 'vitest';
import { corpoSse, TURNO_OK } from '../__fixtures__/assistente';
import { AgenteErro } from '../lib/agente.client';
import { AgenteChatClient } from './agente-chat.client';

const sse = (status = 200, tipo = 'text/event-stream; charset=utf-8') =>
  new Response(corpoSse(TURNO_OK), { status, headers: { 'content-type': tipo } });

function cliente(resposta: Response | Error, chatToken: string | undefined = 'segredo') {
  const fetch = vi.fn(async () => {
    if (resposta instanceof Error) throw resposta;
    return resposta;
  });
  return {
    fetch,
    c: new AgenteChatClient({ url: 'http://agente:8000', chatToken, fetch: fetch as never }),
  };
}

const CONVERSA = '6f1b6c2e-7d1c-4a55-9d7b-0f3c2b9a1e10';

describe('AgenteChatClient.abrirTurno', () => {
  it('POST /chat com as duas credenciais e o corpo em snake_case', async () => {
    const { c, fetch } = cliente(sse());
    const sinal = new AbortController().signal;
    const corpo = await c.abrirTurno('tok', { conversaId: CONVERSA, mensagem: 'oi' }, sinal);
    expect(await new Response(corpo).text()).toBe(TURNO_OK.join(''));
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('http://agente:8000/chat');
    expect(init.headers).toMatchObject({
      'x-chat-token': 'segredo',
      authorization: 'Bearer tok',
      accept: 'text/event-stream',
    });
    expect(JSON.parse(String(init.body))).toEqual({ conversa_id: CONVERSA, mensagem: 'oi' });
    expect(init.signal).toBe(sinal);
  });

  it('retomada vai como retomada.aprovado', async () => {
    const { c, fetch } = cliente(sse());
    await c.abrirTurno(
      'tok',
      { conversaId: CONVERSA, retomada: { aprovado: false } },
      new AbortController().signal,
    );
    const init = (fetch.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect(JSON.parse(String(init.body))).toEqual({
      conversa_id: CONVERSA,
      retomada: { aprovado: false },
    });
  });

  it('sem AGENTE_CHAT_TOKEN: 503 sem chamar o agente', async () => {
    const { c, fetch } = cliente(sse(), '');
    expect(c.configurado).toBe(false);
    const erro = await c
      .abrirTurno('tok', { conversaId: CONVERSA, mensagem: 'oi' }, new AbortController().signal)
      .catch((e) => e);
    expect(erro).toBeInstanceOf(AgenteErro);
    expect(erro.status).toBe(503);
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([
    [409, 409],
    [503, 503],
    [401, 502],
    [500, 502],
  ])('agente responde %i antes do stream → %i', async (de, para) => {
    const { c } = cliente(new Response('{"detail":"x"}', { status: de }));
    const erro = await c
      .abrirTurno('tok', { conversaId: CONVERSA, mensagem: 'oi' }, new AbortController().signal)
      .catch((e) => e);
    expect(erro.status).toBe(para);
    expect(erro.message).not.toContain('detail');
  });

  it('rede fora = 502; resposta que não é SSE = 502', async () => {
    for (const r of [new TypeError('fetch failed'), sse(200, 'application/json')]) {
      const { c } = cliente(r);
      const erro = await c
        .abrirTurno('tok', { conversaId: CONVERSA, mensagem: 'oi' }, new AbortController().signal)
        .catch((e) => e);
      expect(erro).toMatchObject({ status: 502 });
    }
  });

  it('abortado antes da resposta: repassa o abort (não é erro do agente)', async () => {
    const ctrl = new AbortController();
    ctrl.abort();
    const { c } = cliente(new DOMException('abortado', 'AbortError'));
    const erro = await c
      .abrirTurno('tok', { conversaId: CONVERSA, mensagem: 'oi' }, ctrl.signal)
      .catch((e) => e);
    expect(erro).not.toBeInstanceOf(AgenteErro);
  });
});

describe('AgenteChatClient.historico', () => {
  const historico = {
    conversa_id: CONVERSA,
    mensagens: [
      { id: 'h1', papel: 'usuario', texto: 'diesel?' },
      {
        id: 'a1',
        papel: 'assistente',
        texto: 'R$ 1,00.',
        artefatos: [
          { toolCallId: 'c1', kind: 'metric', title: 'Gasto', value: 100, unit: 'centavos' },
        ],
        // #107: a consulta de cada artefato passa inteira (o "Fixar no painel" usa)
        chamadas: [{ id: 'c1', nome: 'gastos_por_periodo', args: { de: '2026-10' } }],
      },
    ],
    pendente: null,
  };

  it('GET /chat/conversas/:id validado com zod', async () => {
    const { c, fetch } = cliente(Response.json(historico));
    expect(await c.historico('tok', CONVERSA)).toEqual(historico);
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`http://agente:8000/chat/conversas/${CONVERSA}`);
    expect(init.headers).toEqual({ 'x-chat-token': 'segredo', authorization: 'Bearer tok' });
  });

  it('fora do contrato, rede fora ou status ruim = erro do agente', async () => {
    for (const [r, status] of [
      [Response.json({ mensagens: 'x' }), 502],
      [new TypeError('fetch failed'), 502],
      [new Response('', { status: 503 }), 503],
    ] as const) {
      const { c } = cliente(r);
      expect(await c.historico('tok', CONVERSA).catch((e) => e)).toMatchObject({ status });
    }
  });
});
