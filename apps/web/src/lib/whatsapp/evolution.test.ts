import { describe, expect, it, vi } from 'vitest';
import { AdaptadorEvolution, EvolutionErro, formatarJid } from './evolution';

type Rota = (url: string, init: RequestInit) => Response | Promise<Response>;

function fetchFalso(rota: Rota) {
  return vi.fn(async (url: string | URL | Request, init?: RequestInit) =>
    rota(String(url), init ?? {}),
  ) as unknown as typeof fetch & ReturnType<typeof vi.fn>;
}

const json = (corpo: unknown, status = 200) => Response.json(corpo, { status });

const criar = (f: typeof fetch) =>
  new AdaptadorEvolution({
    url: 'https://evo.exemplo.com/',
    apiKey: 'segredo-123',
    instancia: 'frota agente',
    fetch: f,
    agora: () => 0,
  });

describe('formatarJid', () => {
  it('formata o número do WhatsApp', () => {
    expect(formatarJid('5566998760360@s.whatsapp.net')).toBe('+55 66 99876-0360');
    expect(formatarJid('556699876036:12@s.whatsapp.net')).toBe('+55 66 9987-6036');
    expect(formatarJid('123@x')).toBe('+123');
    expect(formatarJid(null)).toBeNull();
    expect(formatarJid('@x')).toBeNull();
  });
});

describe('AdaptadorEvolution', () => {
  it('status conectado busca número e nome, com header apikey', async () => {
    const f = fetchFalso((url) => {
      if (url.includes('/connectionState/'))
        return json({ instance: { instanceName: 'x', state: 'open' } });
      if (url.includes('/fetchInstances'))
        return json([
          {
            name: 'frota agente',
            ownerJid: '5566998760360@s.whatsapp.net',
            profileName: 'Frota 360',
          },
        ]);
      return json({}, 500);
    });
    const s = await criar(f).status();
    expect(s).toEqual({
      modo: 'evolution',
      instancia: 'frota agente',
      estado: 'conectado',
      numero: '+55 66 99876-0360',
      nome: 'Frota 360',
    });
    const [url, init] = f.mock.calls[0]!;
    expect(url).toBe('https://evo.exemplo.com/instance/connectionState/frota%20agente');
    expect((init as RequestInit).headers).toMatchObject({ apikey: 'segredo-123' });
  });

  it('connecting vira aguardando leitura; close vira desconectado', async () => {
    let state = 'connecting';
    const a = criar(fetchFalso(() => json({ instance: { state } })));
    expect((await a.status()).estado).toBe('aguardando_leitura');
    state = 'close';
    expect((await a.status()).estado).toBe('desconectado');
  });

  it('se fetchInstances falhar, o status conectado continua sem número', async () => {
    const a = criar(
      fetchFalso((url) =>
        url.includes('connectionState') ? json({ instance: { state: 'open' } }) : json({}, 500),
      ),
    );
    expect(await a.status()).toMatchObject({ estado: 'conectado', numero: null, nome: null });
  });

  it('gerarQr devolve a imagem base64 como data URL e a expiração', async () => {
    const a = criar(fetchFalso(() => json({ base64: 'iVBORw0KGgo=', code: '2@abc', count: 1 })));
    expect(await a.gerarQr()).toEqual({
      imagem: 'data:image/png;base64,iVBORw0KGgo=',
      expiraEm: new Date(40_000).toISOString(),
    });
    const b = criar(fetchFalso(() => json({ base64: 'data:image/png;base64,AAA' })));
    expect((await b.gerarQr()).imagem).toBe('data:image/png;base64,AAA');
  });

  it('gerarQr sem base64 dá erro claro', async () => {
    const a = criar(fetchFalso(() => json({ count: 0 })));
    await expect(a.gerarQr()).rejects.toThrow(/não devolveu o QR/);
  });

  it('desconectar chama DELETE /instance/logout', async () => {
    const f = fetchFalso(() => json({ status: 'SUCCESS' }));
    await criar(f).desconectar();
    const [url, init] = f.mock.calls[0]!;
    expect(url).toBe('https://evo.exemplo.com/instance/logout/frota%20agente');
    expect((init as RequestInit).method).toBe('DELETE');
  });

  it('erros HTTP e de rede viram EvolutionErro sem vazar a apikey', async () => {
    for (const [status, msg] of [
      [401, /recusou a chave/],
      [404, /não existe/],
      [500, /respondeu 500/],
    ] as const) {
      const erro = await criar(fetchFalso(() => json({}, status)))
        .status()
        .catch((e: unknown) => e);
      expect(erro).toBeInstanceOf(EvolutionErro);
      expect((erro as Error).message).toMatch(msg);
      expect((erro as Error).message).not.toContain('segredo-123');
    }
    const rede = criar(
      fetchFalso(() => {
        throw new TypeError('fetch failed');
      }),
    );
    await expect(rede.status()).rejects.toThrow(/Não foi possível falar/);
  });

  it('resposta fora do formato é rejeitada', async () => {
    await expect(criar(fetchFalso(() => json({ x: 1 }))).status()).rejects.toThrow(/inesperada/);
    await expect(criar(fetchFalso(() => json({ base64: 1 }))).gerarQr()).rejects.toThrow(
      /inesperada/,
    );
  });
});
