import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { METAS, NOTA, RESULTADO, fetchFalso } from './__fixtures__/respostas';
import {
  ApiError,
  IndicadoresApi,
  metaSchema,
  metasListaSchema,
  notaRespostaSchema,
  obterOpcoes,
  resultadoSchema,
} from './api';

const api = (http: typeof fetch, token?: string) =>
  new IndicadoresApi('http://api', async () => token, http);

describe('IndicadoresApi', () => {
  it('GET com query sem vazios, token no header e resposta validada', async () => {
    let cabecalhos: HeadersInit | undefined;
    const { http, chamadas } = fetchFalso();
    const espiao = (async (url: string, init?: RequestInit) => {
      cabecalhos = init?.headers;
      return http(url, init);
    }) as typeof fetch;
    const r = await api(espiao, 'tok').get('/metas/resultado', resultadoSchema, {
      de: '2026-11',
      empresa: undefined,
    });
    expect(chamadas).toEqual(['/metas/resultado?de=2026-11']);
    expect(cabecalhos).toMatchObject({ authorization: 'Bearer tok' });
    expect(r.linhas[0]).toMatchObject({ filial: 'Alfa', departamento: 'Serviços' });
    expect(r.linhas[0]!.custoKm).toHaveProperty('km');
  });

  it('POST e PATCH mandam o método e o corpo JSON', async () => {
    const pedidos: { metodo?: string; corpo?: BodyInit | null }[] = [];
    const http = (async (_url: string, init?: RequestInit) => {
      pedidos.push({ metodo: init?.method, corpo: init?.body });
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }) as unknown as typeof fetch;
    const schema = z.object({ ok: z.boolean() });
    await api(http).post('/x', { a: 1 }, schema);
    await api(http).patch('/x/1', { b: 2 }, schema);
    expect(pedidos).toEqual([
      { metodo: 'POST', corpo: '{"a":1}' },
      { metodo: 'PATCH', corpo: '{"b":2}' },
    ]);
  });

  it('PUT com corpo JSON; erro da API vira ApiError com a mensagem', async () => {
    const { http } = fetchFalso('/metas');
    await expect(api(http).put('/metas', {}, metaSchema)).rejects.toThrow(
      new ApiError(403, 'Seu perfil não vê a visão da diretoria.'),
    );
    const validacao = (async () =>
      new Response(JSON.stringify({ erros: [{ campo: 'de', mensagem: 'inválido' }] }), {
        status: 400,
      })) as unknown as typeof fetch;
    await expect(api(validacao).get('/x', metaSchema)).rejects.toThrow('de: inválido');
    const lista = (async () =>
      new Response(JSON.stringify({ message: ['a', 'b'] }), {
        status: 400,
      })) as unknown as typeof fetch;
    await expect(api(lista).get('/x', metaSchema)).rejects.toThrow('a; b');
    const semCorpo = (async () => new Response('x', { status: 500 })) as unknown as typeof fetch;
    await expect(api(semCorpo).get('/x', metaSchema)).rejects.toThrow('Falha na API (500)');
    const fora = (async () => {
      throw new Error('rede');
    }) as unknown as typeof fetch;
    await expect(api(fora).get('/x', metaSchema)).rejects.toThrow(/Ela está no ar/);
  });

  it('POST manda o corpo JSON e valida a resposta', async () => {
    let enviado: RequestInit | undefined;
    const http = (async (_url: string, init?: RequestInit) => {
      enviado = init;
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }) as unknown as typeof fetch;
    const { z } = await import('zod');
    expect(await api(http).post('/x', { a: 1 }, z.object({ ok: z.boolean() }))).toEqual({
      ok: true,
    });
    expect(enviado).toMatchObject({ method: 'POST', body: '{"a":1}' });
    expect(enviado?.headers).toMatchObject({ 'content-type': 'application/json' });
  });

  it('schemas: metas, nota e opções dos filtros em camelCase', async () => {
    expect(metasListaSchema.parse(METAS)[0]).toMatchObject({
      filialId: null,
      combustivelLitrosMes: 300,
      padrao: true,
      simulado: true,
    });
    expect(metasListaSchema.parse(METAS)[1]!.simulado).toBe(false);
    expect(notaRespostaSchema.parse(NOTA).itens).toHaveLength(2);
    expect(resultadoSchema.parse({ ...RESULTADO, simulado: undefined }).simulado).toBe(false);
    const { http } = fetchFalso();
    const opcoes = await obterOpcoes(api(http));
    expect(opcoes.filiais[0]).toMatchObject({ cidade: 'Alfa', empresaId: expect.any(String) });
    expect(opcoes.departamentos.map((d) => d.nome)).toEqual(['Serviços', 'Comercial']);
  });
});
