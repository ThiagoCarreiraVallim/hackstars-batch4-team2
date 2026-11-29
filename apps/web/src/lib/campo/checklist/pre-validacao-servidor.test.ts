// Route Handler da pré-validação (#86) com API falsa. Arquivos sintéticos, sem foto real.
import type { AuthUser } from '@frota/auth';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from './api';
import { TEXTO_SEM_ANALISE } from './pre-validacao';
import { processarPreValidacao } from './pre-validacao-servidor';

const CONDUTOR = { sub: 'u1', roles: ['condutor'], scopes: [] } as unknown as AuthUser;
const FE = '7f000000-0000-4000-8000-000000000001';
const VEICULO = 'c1000000-0000-4000-8000-000000000005';
const APROVADA = { situacao: 'aprovada' as const, motivo: null, dicas: [], token: 't' };

function form(campos: Record<string, string>, arquivo: Blob | null = jpeg()) {
  const f = new FormData();
  for (const [k, v] of Object.entries(campos)) f.set(k, v);
  if (arquivo) f.set('arquivo', arquivo, 'foto.jpg');
  return f;
}
function jpeg(tamanho = 4, type = 'image/jpeg') {
  return new Blob(['x'.repeat(tamanho)], { type });
}

describe('processarPreValidacao', () => {
  it('repassa foto e campos válidos para a API (id inválido é descartado)', async () => {
    const preValidarFoto = vi.fn().mockResolvedValue(APROVADA);
    const r = await processarPreValidacao(
      form({ foto_exigida_id: FE, posicao: 'frente', veiculo_id: 'não-é-uuid' }),
      { sessao: CONDUTOR, api: { preValidarFoto } },
    );
    expect(r).toEqual({ ok: true, resultado: APROVADA });
    const saida = preValidarFoto.mock.calls[0]![0] as FormData;
    expect(saida.get('foto_exigida_id')).toBe(FE);
    expect(saida.get('posicao')).toBe('frente');
    expect(saida.get('veiculo_id')).toBeNull();
    expect(saida.get('arquivo')).toBeInstanceOf(Blob);

    await processarPreValidacao(form({ posicao: 'frente', veiculo_id: VEICULO }), {
      sessao: CONDUTOR,
      api: { preValidarFoto },
    });
    expect((preValidarFoto.mock.calls[1]![0] as FormData).get('veiculo_id')).toBe(VEICULO);
  });

  it('sem permissão é 403; sem arquivo ou sem posição é 400', async () => {
    const preValidarFoto = vi.fn();
    const deps = { sessao: CONDUTOR, api: { preValidarFoto } };
    expect(
      await processarPreValidacao(form({ posicao: 'frente' }), { ...deps, sessao: null }),
    ).toMatchObject({ ok: false, status: 403 });
    expect(await processarPreValidacao(form({ posicao: 'frente' }, null), deps)).toMatchObject({
      ok: false,
      status: 400,
    });
    expect(await processarPreValidacao(form({}), deps)).toMatchObject({ ok: false, status: 400 });
    expect(preValidarFoto).not.toHaveBeenCalled();
  });

  it('formato ou tamanho sem análise, 429 e erro da API viram indefinida', async () => {
    const preValidarFoto = vi.fn();
    const deps = { sessao: CONDUTOR, api: { preValidarFoto } };
    expect(
      await processarPreValidacao(form({ posicao: 'frente' }, jpeg(4, 'image/webp')), deps),
    ).toMatchObject({ ok: true, resultado: { situacao: 'indefinida', motivo: TEXTO_SEM_ANALISE } });
    expect(
      await processarPreValidacao(form({ posicao: 'frente' }, jpeg(5 * 1024 * 1024 + 1)), deps),
    ).toMatchObject({ ok: true, resultado: { situacao: 'indefinida' } });
    expect(preValidarFoto).not.toHaveBeenCalled();

    preValidarFoto.mockRejectedValueOnce(new ApiError(429, 'Espere um minuto e tente de novo.'));
    expect(await processarPreValidacao(form({ posicao: 'frente' }), deps)).toMatchObject({
      resultado: { situacao: 'indefinida', motivo: 'Espere um minuto e tente de novo.' },
    });
    preValidarFoto.mockRejectedValueOnce(new ApiError(502, 'x'));
    expect(await processarPreValidacao(form({ posicao: 'frente' }), deps)).toMatchObject({
      resultado: { situacao: 'indefinida', motivo: TEXTO_SEM_ANALISE, token: null },
    });
  });
});
