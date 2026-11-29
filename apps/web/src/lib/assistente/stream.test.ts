import { describe, expect, it, vi } from 'vitest';
import { FIXTURE_SSE, corpoSse, quadro } from './__fixtures__/chat';
import { ErroChat, ROTA_CHAT, abrirTurnoChat, lerEventosChat } from './stream';

async function todos<T>(gerador: AsyncGenerator<T>): Promise<T[]> {
  const lista: T[] = [];
  for await (const item of gerador) lista.push(item);
  return lista;
}

describe('lerEventosChat', () => {
  it('lê a fixture real do agente em pedaços (inclusive no meio de um acento)', async () => {
    const eventos = await todos(lerEventosChat(corpoSse(FIXTURE_SSE, 5)));
    expect(eventos.map((e) => e.evento)).toEqual([
      'start',
      'plan',
      'updates',
      'updates',
      'artifact',
      'messages',
      'updates',
      'validation',
      'messages/complete',
      'done',
      'start',
      'updates',
      'updates',
      'done',
      'start',
      'error',
      'done',
    ]);
    const mensagem = eventos.find((e) => e.evento === 'messages');
    expect(mensagem?.evento === 'messages' && mensagem.dados[0].content).toContain('diesel custou');
  });

  it('descarta evento desconhecido e quadro fora do schema, e lê o último sem linha em branco', async () => {
    const texto = [
      quadro('ping', {}),
      quadro('artifact', { toolCallId: 'x', kind: 'mapa', title: 'Mapa' }),
      'event: done\ndata: {"status":"completed","durationMs":1,"ferramentas":[]}',
    ].join('');
    const eventos = await todos(lerEventosChat(corpoSse(texto, 64)));
    expect(eventos.map((e) => e.evento)).toEqual(['done']);
  });
});

describe('abrirTurnoChat', () => {
  it('posta o pedido na rota do web e devolve os eventos', async () => {
    const http = vi.fn().mockResolvedValue(new Response(corpoSse(FIXTURE_SSE, 64)));
    const eventos = await todos(await abrirTurnoChat({ mensagem: 'oi' }, { http }));
    expect(http).toHaveBeenCalledWith(
      ROTA_CHAT,
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ mensagem: 'oi' }) }),
    );
    expect(eventos[0]?.evento).toBe('start');
  });

  it('erro de status vira ErroChat com a mensagem da API', async () => {
    const http = vi
      .fn()
      .mockResolvedValue(Response.json({ message: 'Espere um pouco.' }, { status: 429 }));
    await expect(abrirTurnoChat({ mensagem: 'oi' }, { http })).rejects.toMatchObject({
      name: 'ErroChat',
      status: 429,
      message: 'Espere um pouco.',
    });
    http.mockResolvedValue(new Response('quebrado', { status: 502 }));
    await expect(abrirTurnoChat({ mensagem: 'oi' }, { http })).rejects.toThrow('(502)');
  });

  it('sem rede: ErroChat com status 0; cancelado: repassa o abort', async () => {
    const http = vi.fn().mockRejectedValue(new TypeError('failed to fetch'));
    const erro = await abrirTurnoChat({ mensagem: 'oi' }, { http }).catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(ErroChat);
    expect((erro as ErroChat).status).toBe(0);

    const c = new AbortController();
    c.abort();
    const abortado = new DOMException('parou', 'AbortError');
    http.mockRejectedValue(abortado);
    await expect(abrirTurnoChat({ mensagem: 'oi' }, { http, signal: c.signal })).rejects.toBe(
      abortado,
    );
  });
});
