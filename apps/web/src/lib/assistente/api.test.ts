import { describe, expect, it, vi } from 'vitest';
import { METRIC, UUID_CONVERSA } from './__fixtures__/chat';
import { ApiError, AssistenteApi, corpoDoPedido } from './api';

const json = (corpo: unknown, status = 200) => Response.json(corpo, { status });

function api(res: Response | Error) {
  const http = vi.fn();
  if (res instanceof Error) http.mockRejectedValue(res);
  else http.mockResolvedValue(res);
  return { http, api: new AssistenteApi('http://api', async () => 'tok', http as never) };
}

const ACAO = {
  tool_call_id: 'c1',
  ferramenta: 'aprovar_checklists',
  titulo: 'Aprovar checklist',
  argumentos: { placas: ['RQX1A23'] },
  resumo: 'Aprovar o checklist de RQX1A23',
};

describe('AssistenteApi', () => {
  it('lista as conversas em camelCase com o token', async () => {
    const { http, api: a } = api(
      json([
        {
          id: UUID_CONVERSA,
          titulo: 'Diesel',
          criado_em: '2026-11-01T10:00:00.000Z',
          atualizado_em: '2026-11-01T10:05:00.000Z',
        },
      ]),
    );
    expect(await a.listar()).toEqual([
      {
        id: UUID_CONVERSA,
        titulo: 'Diesel',
        criadoEm: '2026-11-01T10:00:00.000Z',
        atualizadoEm: '2026-11-01T10:05:00.000Z',
      },
    ]);
    expect(http.mock.calls[0]![0]).toBe('http://api/assistente/conversas');
    expect(http.mock.calls[0]![1].headers.authorization).toBe('Bearer tok');
  });

  it('conversa: descarta artefato fora do contrato e lê a confirmação pendente', async () => {
    const { api: a } = api(
      json({
        id: UUID_CONVERSA,
        titulo: 'Diesel',
        criado_em: '2026-11-01T10:00:00.000Z',
        atualizado_em: '2026-11-01T10:05:00.000Z',
        mensagens: [
          { id: 'm1', papel: 'usuario', texto: 'oi' },
          {
            id: 'm2',
            papel: 'assistente',
            texto: 'R$ 12.345,67',
            artefatos: [
              { toolCallId: 'c1', ...METRIC },
              { toolCallId: 'c2', kind: 'mapa', title: 'Mapa' },
            ],
            chamadas: [
              { id: 'c1', nome: 'gastos_por_periodo', args: { de: '2026-10' } },
              { id: 1 },
            ],
          },
        ],
        pendente: { id: 'i1', acoes: [ACAO, { quebrada: true }], texto: 'Confirma?' },
      }),
    );
    const c = await a.conversa(UUID_CONVERSA);
    expect(c.mensagens[0]!.artefatos).toEqual([]);
    expect(c.mensagens[1]!.artefatos.map((x) => x.kind)).toEqual(['metric']);
    // a chamada torta cai fora; a boa vai para o "Fixar no painel" (#107)
    expect(c.mensagens[0]!.chamadas).toEqual([]);
    expect(c.mensagens[1]!.chamadas).toEqual([
      { id: 'c1', nome: 'gastos_por_periodo', args: { de: '2026-10' } },
    ]);
    expect(c.pendente).toEqual({ tipo: 'confirmacao', acoes: [ACAO], texto: 'Confirma?' });
  });

  it('pendente sem ação válida vira null', async () => {
    const { api: a } = api(
      json({
        id: UUID_CONVERSA,
        titulo: 'x',
        criado_em: '2026-11-01T10:00:00.000Z',
        atualizado_em: '2026-11-01T10:00:00.000Z',
        mensagens: [],
        pendente: { id: null, acoes: [{}], texto: 'Confirma?' },
      }),
    );
    expect((await a.conversa(UUID_CONVERSA)).pendente).toBeNull();
  });

  it('abre o turno com o corpo em snake_case e repassa o SSE', async () => {
    const corpo = new Response('event: done\ndata: {}\n\n');
    const { http, api: a } = api(corpo);
    const res = await a.abrirTurno({ conversaId: UUID_CONVERSA, retomada: { aprovado: true } });
    expect(res).toBe(corpo);
    const [url, init] = http.mock.calls[0]!;
    expect(url).toBe('http://api/assistente/chat');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({
      conversa_id: UUID_CONVERSA,
      retomada: { aprovado: true },
    });
  });

  it('erro da API vira ApiError com a mensagem; sem rede, 502', async () => {
    await expect(
      api(json({ message: 'Seu perfil não usa o assistente.' }, 403)).api.listar(),
    ).rejects.toMatchObject({ status: 403, message: 'Seu perfil não usa o assistente.' });
    await expect(api(new TypeError('fetch failed')).api.listar()).rejects.toMatchObject({
      status: 502,
    });
    expect(new ApiError(1, 'x')).toBeInstanceOf(Error);
  });

  it('cancelado pela pessoa repassa o abort', async () => {
    const c = new AbortController();
    c.abort();
    const abortado = new DOMException('parou', 'AbortError');
    await expect(api(abortado).api.abrirTurno({ mensagem: 'oi' }, c.signal)).rejects.toBe(abortado);
  });
});

describe('corpoDoPedido', () => {
  it('só manda o que veio', () => {
    expect(corpoDoPedido({ mensagem: 'oi' })).toEqual({ mensagem: 'oi' });
  });
});
