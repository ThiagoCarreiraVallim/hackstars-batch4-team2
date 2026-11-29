import { describe, expect, it, vi } from 'vitest';
import { corpoSse, quadro, turnosDaFixture } from './__fixtures__/chat';
import type { AcaoChat } from './estado';
import { MSG_CAIU, executarTurno } from './turno';

const resposta = (texto: string) => vi.fn().mockResolvedValue(new Response(corpoSse(texto, 32)));

describe('executarTurno', () => {
  const [ok, confirmacao, erro] = turnosDaFixture();

  it('despacha cada evento e devolve a conversa e o status do done', async () => {
    const acoes: AcaoChat[] = [];
    const r = await executarTurno({ mensagem: 'oi' }, (a) => acoes.push(a), { http: resposta(ok) });
    expect(r).toEqual({ conversaId: 'c1', status: 'completed' });
    expect(acoes.every((a) => a.tipo === 'evento')).toBe(true);
    expect(acoes.map((a) => (a.tipo === 'evento' ? a.quadro.evento : a.tipo))).toContain(
      'artifact',
    );
  });

  it('confirmação e erro do agente terminam com o status do done', async () => {
    const http = resposta(confirmacao);
    expect((await executarTurno({ mensagem: 'x' }, () => {}, { http })).status).toBe('interrupted');
    expect(
      (await executarTurno({ mensagem: 'x' }, () => {}, { http: resposta(erro) })).status,
    ).toBe('error');
  });

  it('stream que fecha sem done vira falha', async () => {
    const acoes: AcaoChat[] = [];
    const http = resposta(quadro('start', { conversationId: 'c2', runId: 'r' }));
    const r = await executarTurno({ mensagem: 'x' }, (a) => acoes.push(a), { http });
    expect(r).toEqual({ conversaId: 'c2', status: 'falhou' });
    expect(acoes.at(-1)).toEqual({ tipo: 'falhar', mensagem: MSG_CAIU });
  });

  it('erro de status passa a mensagem da API; queda no meio, a mensagem padrão', async () => {
    const acoes: AcaoChat[] = [];
    const http = vi
      .fn()
      .mockResolvedValue(Response.json({ message: 'Conversa não encontrada.' }, { status: 404 }));
    await executarTurno({ mensagem: 'x', conversaId: 'c' } as never, (a) => acoes.push(a), {
      http,
    });
    expect(acoes).toEqual([{ tipo: 'falhar', mensagem: 'Conversa não encontrada.' }]);

    const quebrado = new ReadableStream<Uint8Array>({
      start(ctrl) {
        ctrl.error(new Error('conexão caiu'));
      },
    });
    acoes.length = 0;
    await executarTurno({ mensagem: 'x' }, (a) => acoes.push(a), {
      http: vi.fn().mockResolvedValue(new Response(quebrado)),
    });
    expect(acoes).toEqual([{ tipo: 'falhar', mensagem: MSG_CAIU }]);
  });

  it('parar (abort) encerra sem erro', async () => {
    const c = new AbortController();
    const http = vi.fn().mockImplementation(() => {
      c.abort();
      return Promise.reject(new DOMException('parou', 'AbortError'));
    });
    const acoes: AcaoChat[] = [];
    const r = await executarTurno({ mensagem: 'x' }, (a) => acoes.push(a), {
      http,
      signal: c.signal,
    });
    expect(r.status).toBe('cancelado');
    expect(acoes).toEqual([{ tipo: 'parar' }]);
  });
});
