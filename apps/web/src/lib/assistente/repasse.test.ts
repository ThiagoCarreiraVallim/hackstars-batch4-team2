import { describe, expect, it, vi } from 'vitest';
import { CONVERSA, UUID_CONVERSA } from './__fixtures__/chat';
import { ApiError } from './api';
import {
  CABECALHOS_SSE,
  MSG_SEM_PERFIL,
  podeConversar,
  responderChat,
  responderConversa,
  responderLista,
} from './repasse';

const gestor = { papeis: ['gestao_frota' as const] };
const condutor = { papeis: ['condutor' as const] };

const pedido = (corpo: unknown, signal?: AbortSignal) =>
  new Request('http://web/api/assistente/chat', {
    method: 'POST',
    body: typeof corpo === 'string' ? corpo : JSON.stringify(corpo),
    signal,
  });

describe('podeConversar', () => {
  it('gestão, diretoria, financeiro e TI sim; condutor, prestador e sem sessão não', () => {
    for (const p of [
      'gestor_filial',
      'gestao_frota',
      'diretoria',
      'financeiro',
      'admin_ti',
    ] as const)
      expect(podeConversar({ papeis: [p] })).toBe(true);
    expect(podeConversar(condutor)).toBe(false);
    expect(podeConversar({ papeis: ['prestador'] })).toBe(false);
    expect(podeConversar(null)).toBe(false);
  });
});

describe('responderChat', () => {
  it('condutor recebe 403 sem chegar à API', async () => {
    const abrirTurno = vi.fn();
    const res = await responderChat(condutor, { abrirTurno }, pedido({ mensagem: 'oi' }));
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ message: MSG_SEM_PERFIL });
    expect(abrirTurno).not.toHaveBeenCalled();
  });

  it('corpo fora do contrato dá 400', async () => {
    const abrirTurno = vi.fn();
    expect((await responderChat(gestor, { abrirTurno }, pedido('{'))).status).toBe(400);
    const sem = await responderChat(
      gestor,
      { abrirTurno },
      pedido({ retomada: { aprovado: true } }),
    );
    expect(sem.status).toBe(400);
    expect((await sem.json()).message).toContain('conversa_id');
    expect(abrirTurno).not.toHaveBeenCalled();
  });

  it('repassa o SSE da API como veio, com o signal do pedido', async () => {
    const corpo = 'event: done\ndata: {}\n\n';
    const abrirTurno = vi.fn().mockResolvedValue(new Response(corpo));
    const req = pedido({ conversaId: UUID_CONVERSA, mensagem: 'oi' });
    const res = await responderChat(gestor, { abrirTurno }, req);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe(CABECALHOS_SSE['content-type']);
    expect(await res.text()).toBe(corpo);
    expect(abrirTurno).toHaveBeenCalledWith(
      { conversaId: UUID_CONVERSA, mensagem: 'oi' },
      req.signal,
    );
  });

  it('erro da API mantém status e mensagem (401 vira 403); outro erro, 502', async () => {
    const limite = vi.fn().mockRejectedValue(new ApiError(429, 'Espere um pouco.'));
    const r429 = await responderChat(gestor, { abrirTurno: limite }, pedido({ mensagem: 'oi' }));
    expect(r429.status).toBe(429);
    expect(await r429.json()).toEqual({ message: 'Espere um pouco.' });

    const sem = vi.fn().mockRejectedValue(new ApiError(401, 'Token inválido'));
    expect(
      (await responderChat(gestor, { abrirTurno: sem }, pedido({ mensagem: 'oi' }))).status,
    ).toBe(403);
    const outro = vi.fn().mockRejectedValue(new Error('x'));
    expect(
      (await responderChat(gestor, { abrirTurno: outro }, pedido({ mensagem: 'oi' }))).status,
    ).toBe(502);
    const vazio = vi.fn().mockResolvedValue(new Response(null));
    expect(
      (await responderChat(gestor, { abrirTurno: vazio }, pedido({ mensagem: 'oi' }))).status,
    ).toBe(502);
  });

  it('pedido cancelado não vira erro para a tela', async () => {
    const c = new AbortController();
    const abrirTurno = vi.fn().mockImplementation(() => {
      c.abort();
      return Promise.reject(new DOMException('parou', 'AbortError'));
    });
    const res = await responderChat(gestor, { abrirTurno }, pedido({ mensagem: 'oi' }, c.signal));
    expect(res.status).toBe(499);
  });
});

describe('responderLista e responderConversa', () => {
  it('lista e conversa da própria pessoa', async () => {
    const lista = await responderLista(gestor, { listar: vi.fn().mockResolvedValue([]) });
    expect(await lista.json()).toEqual([]);
    const conversa = vi.fn().mockResolvedValue(CONVERSA);
    const res = await responderConversa(gestor, { conversa }, UUID_CONVERSA);
    expect((await res.json()).id).toBe(UUID_CONVERSA);
  });

  it('sem perfil, 403; id inválido, 404 sem chamar a API; erro da API repassado', async () => {
    expect((await responderLista(condutor, { listar: vi.fn() })).status).toBe(403);
    expect((await responderConversa(null, { conversa: vi.fn() }, UUID_CONVERSA)).status).toBe(403);
    const conversa = vi.fn().mockRejectedValue(new ApiError(404, 'Conversa não encontrada.'));
    expect((await responderConversa(gestor, { conversa }, 'abc')).status).toBe(404);
    expect(conversa).not.toHaveBeenCalled();
    expect((await responderConversa(gestor, { conversa }, UUID_CONVERSA)).status).toBe(404);
    const listar = vi.fn().mockRejectedValue(new ApiError(503, 'Desligado'));
    expect((await responderLista(gestor, { listar })).status).toBe(503);
  });
});
