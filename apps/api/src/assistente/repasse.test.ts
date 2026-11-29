import { LeitorSse, lerEventoChat } from '@frota/domain';
import { describe, expect, it } from 'vitest';
import { TURNO_OK, corpoSse, quadro } from '../__fixtures__/assistente';
import { MSG_QUEDA, quadrosDeQueda, repassarSse } from './repasse';

function coletor() {
  const pedacos: string[] = [];
  const texto = new TextDecoder();
  return {
    pedacos,
    escrever: (p: Uint8Array | string) => pedacos.push(typeof p === 'string' ? p : texto.decode(p)),
    tudo: () => pedacos.join(''),
  };
}

describe('repassarSse', () => {
  it('copia os bytes sem mexer e lê o done', async () => {
    const c = coletor();
    const resumo = await repassarSse(corpoSse(TURNO_OK), c.escrever, new AbortController().signal);
    expect(c.tudo()).toBe(TURNO_OK.join(''));
    expect(resumo).toEqual({ status: 'completed', ferramentas: ['gastos_por_periodo'] });
  });

  it('done partido em dois pedaços também conta', async () => {
    const done = quadro('done', { status: 'interrupted', durationMs: 1, ferramentas: [] });
    const c = coletor();
    const resumo = await repassarSse(
      corpoSse([done.slice(0, 12), done.slice(12)]),
      c.escrever,
      new AbortController().signal,
    );
    expect(resumo.status).toBe('interrupted');
  });

  it('agente que cai no meio: a API fecha o turno com error + done', async () => {
    const c = coletor();
    const resumo = await repassarSse(
      corpoSse([TURNO_OK[0]!], { falhar: true }),
      c.escrever,
      new AbortController().signal,
      Date.now() - 50,
    );
    expect(resumo).toEqual({ status: 'error', ferramentas: [] });
    const eventos = new LeitorSse().empurrar(c.tudo()).map(lerEventoChat);
    expect(eventos.map((e) => e?.evento)).toEqual(['start', 'error', 'done']);
    expect(eventos[1]?.dados).toEqual({ code: 'AGENTE_INTERNO', message: MSG_QUEDA });
  });

  it('agente que fecha sem done também ganha error + done', async () => {
    const c = coletor();
    const resumo = await repassarSse(
      corpoSse([TURNO_OK[0]!]),
      c.escrever,
      new AbortController().signal,
    );
    expect(resumo.status).toBe('error');
    expect(c.tudo()).toContain('event: done');
  });

  it('cliente que fecha o stream: cancelado, nada mais é escrito', async () => {
    const cliente = new AbortController();
    const c = coletor();
    const corpo = corpoSse([TURNO_OK[0]!], { segurar: true, signal: cliente.signal });
    const repasse = repassarSse(corpo, c.escrever, cliente.signal);
    await new Promise((r) => setTimeout(r, 5));
    cliente.abort();
    expect(await repasse).toEqual({ status: 'cancelado', ferramentas: [] });
    expect(c.tudo()).toBe(TURNO_OK[0]);
  });

  it('quadrosDeQueda nunca tem duração negativa', () => {
    expect(quadrosDeQueda(-5)).toContain('"durationMs":0');
  });
});
