// Pré-validação no navegador (#86): rota do Next falsa, sem rede de verdade. Blob sintético.
import { describe, expect, it, vi } from 'vitest';
import {
  TEXTO_SEM_ANALISE,
  TEXTO_SEM_REDE,
  indefinida,
  preValidacaoSchema,
  preValidarNoNavegador,
} from './pre-validacao';

const entrada = {
  blob: new Blob(['foto'], { type: 'image/jpeg' }),
  posicao: 'frente',
  fotoExigidaId: 'fe1',
  veiculoId: 'v1',
};
const json = (corpo: unknown, status = 200) =>
  vi.fn(async () => new Response(JSON.stringify(corpo), { status })) as unknown as typeof fetch;

describe('preValidacaoSchema', () => {
  it('snake_case da API; situação desconhecida vira indefinida e perde o token', () => {
    expect(
      preValidacaoSchema.parse({
        situacao: 'aprovada',
        motivo: null,
        dicas: [],
        validacao_token: 't',
      }),
    ).toEqual({ situacao: 'aprovada', motivo: null, dicas: [], token: 't' });
    expect(preValidacaoSchema.parse({ situacao: 'talvez', validacao_token: 't' })).toEqual({
      situacao: 'indefinida',
      motivo: null,
      dicas: [],
      token: null,
    });
  });
});

describe('preValidarNoNavegador', () => {
  it('manda a foto, a posição, a foto exigida e o veículo para a rota do Next', async () => {
    const http = json({
      ok: true,
      resultado: { situacao: 'aprovada', motivo: null, dicas: [], token: 't' },
    });
    expect(await preValidarNoNavegador(entrada, { http, online: true })).toMatchObject({
      situacao: 'aprovada',
      token: 't',
    });
    const [url, init] = (http as unknown as ReturnType<typeof vi.fn>).mock.calls[0]!;
    expect(url).toBe('/campo/checklist/pre-validar');
    const form = (init as RequestInit).body as FormData;
    expect(form.get('posicao')).toBe('frente');
    expect(form.get('foto_exigida_id')).toBe('fe1');
    expect(form.get('veiculo_id')).toBe('v1');
    expect(form.get('arquivo')).toBeInstanceOf(Blob);
  });

  it('sem rede, erro, timeout ou resposta ruim: "Vamos conferir depois" (nunca trava)', async () => {
    const nada = vi.fn();
    expect(await preValidarNoNavegador(entrada, { http: nada, online: false })).toEqual(
      indefinida(TEXTO_SEM_REDE),
    );
    expect(nada).not.toHaveBeenCalled();
    const caiu = vi.fn(async () => {
      throw new TypeError('fetch failed');
    }) as unknown as typeof fetch;
    expect(await preValidarNoNavegador(entrada, { http: caiu, online: true })).toEqual(
      indefinida(TEXTO_SEM_REDE),
    );
    expect(
      await preValidarNoNavegador(entrada, { http: json({ ok: false }, 403), online: true }),
    ).toEqual(indefinida(TEXTO_SEM_ANALISE));
    expect(
      await preValidarNoNavegador(entrada, {
        http: json({ ok: false, status: 400, mensagem: 'x' }),
        online: true,
      }),
    ).toEqual(indefinida(TEXTO_SEM_ANALISE));
    const lento = vi.fn(
      (_: unknown, init?: RequestInit) =>
        new Promise<Response>((_ok, falhar) =>
          init?.signal?.addEventListener('abort', () => falhar(new Error('timeout'))),
        ),
    ) as unknown as typeof fetch;
    expect(
      await preValidarNoNavegador(
        { ...entrada, fotoExigidaId: null },
        {
          http: lento,
          online: true,
          timeoutMs: 5,
        },
      ),
    ).toEqual(indefinida(TEXTO_SEM_REDE));
  });
});
