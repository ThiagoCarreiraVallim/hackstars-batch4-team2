import { describe, expect, it, vi } from 'vitest';
import { RESPOSTA } from './__fixtures__/resumos';
import { ApiError, ResumosWhatsappApi, avisoWhatsapp, carregarResumosConta } from './api';

const json = (status: number, corpo: unknown) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });

describe('ResumosWhatsappApi', () => {
  it('GET com token e resposta validada em camelCase', async () => {
    const http = vi.fn().mockResolvedValue(json(200, RESPOSTA));
    const api = new ResumosWhatsappApi('http://api', async () => 'tk', http);
    const r = await api.listar();
    expect(r.assinaturas[0]).toMatchObject({
      tipo: 'semanal_filial',
      ultimoEnvioEm: expect.any(String),
    });
    const [url, init] = http.mock.calls[0]!;
    expect(url).toBe('http://api/agente/assinaturas');
    expect(init).toMatchObject({ method: 'GET', headers: { authorization: 'Bearer tk' } });
  });

  it('PUT manda só o tipo e o estado', async () => {
    const http = vi.fn().mockResolvedValue(json(200, RESPOSTA));
    await new ResumosWhatsappApi('http://api', async () => undefined, http).alterar(
      'semanal_filial',
      false,
    );
    const [, init] = http.mock.calls[0]!;
    expect(init.method).toBe('PUT');
    expect(init.headers).toEqual({ 'content-type': 'application/json' });
    expect(JSON.parse(init.body)).toEqual({ itens: [{ tipo: 'semanal_filial', ativo: false }] });
  });

  it('erro da API vira ApiError com a mensagem; sem rede = 502', async () => {
    const recusa = vi
      .fn()
      .mockResolvedValue(
        json(403, { message: 'Esse resumo não está disponível para o seu perfil.' }),
      );
    await expect(
      new ResumosWhatsappApi('http://api', async () => 'tk', recusa).alterar(
        'mensal_diretoria',
        true,
      ),
    ).rejects.toMatchObject({
      status: 403,
      message: 'Esse resumo não está disponível para o seu perfil.',
    });
    const semCorpo = vi.fn().mockResolvedValue(new Response('x', { status: 500 }));
    await expect(
      new ResumosWhatsappApi('http://api', async () => 'tk', semCorpo).listar(),
    ).rejects.toMatchObject({ status: 500, message: 'Falha na API (500)' });
    const fora = vi.fn().mockRejectedValue(new TypeError('fetch failed'));
    await expect(
      new ResumosWhatsappApi('http://api', async () => 'tk', fora).listar(),
    ).rejects.toBeInstanceOf(ApiError);
  });
});

describe('avisoWhatsapp e carregarResumosConta', () => {
  it('diz o que falta para o resumo chegar', () => {
    expect(avisoWhatsapp({ telefone: true, consentimento: true })).toBeNull();
    expect(avisoWhatsapp({ telefone: false, consentimento: true })).toMatch(/TI/);
    expect(avisoWhatsapp({ telefone: true, consentimento: false })).toMatch(/responda SIM/);
  });

  it('lista vazia some; falha vira mensagem sem derrubar a página', async () => {
    const api = { listar: vi.fn() };
    api.listar.mockResolvedValueOnce({ ...RESPOSTA, assinaturas: [] });
    expect(await carregarResumosConta(api)).toEqual({ resumos: null, erro: null });
    api.listar.mockResolvedValueOnce(RESPOSTA);
    expect((await carregarResumosConta(api)).resumos).toBe(RESPOSTA);
    api.listar.mockRejectedValueOnce(new Error('LOGTO_API_RESOURCE'));
    expect(await carregarResumosConta(api)).toEqual({
      resumos: null,
      erro: 'Não foi possível carregar os resumos agora.',
    });
  });
});
