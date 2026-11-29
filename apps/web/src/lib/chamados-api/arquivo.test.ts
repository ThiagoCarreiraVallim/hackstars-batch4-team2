import { describe, expect, it, vi } from 'vitest';
import { ApiError } from './api';
import { responderArquivoEvidencia } from './arquivo';

const gestao = { roles: ['gestao_frota'] };

function api(resposta: { contentType: string; contentDisposition?: string | null } | Error) {
  return {
    arquivoEvidencia: vi.fn(async () => {
      if (resposta instanceof Error) throw resposta;
      return {
        bytes: new Uint8Array([1, 2, 3]).buffer,
        contentType: resposta.contentType,
        contentDisposition: resposta.contentDisposition ?? null,
      };
    }),
  };
}

describe('responderArquivoEvidencia', () => {
  it('403 sem chamados:gerir e não chama a API', async () => {
    const a = api({ contentType: 'image/jpeg' });
    const r = await responderArquivoEvidencia({ roles: ['condutor'] }, a, 'c1', 'e1');
    expect(r.status).toBe(403);
    expect(await r.text()).toBe('Seu perfil não atende chamados.');
    expect(a.arquivoEvidencia).not.toHaveBeenCalled();
    expect((await responderArquivoEvidencia(null, a, 'c1', 'e1')).status).toBe(403);
  });
  it('devolve os bytes com o content-type e abre na aba', async () => {
    const a = api({ contentType: 'image/jpeg', contentDisposition: 'inline; filename="pneu.jpg"' });
    const r = await responderArquivoEvidencia(gestao, a, 'c1', 'e1');
    expect(a.arquivoEvidencia).toHaveBeenCalledWith('c1', 'e1');
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toBe('image/jpeg');
    expect(r.headers.get('content-disposition')).toBe('inline; filename="pneu.jpg"');
    expect(r.headers.get('x-content-type-options')).toBe('nosniff');
    expect(r.headers.get('cache-control')).toBe('private, no-store');
    expect(new Uint8Array(await r.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));
  });
  it('tipo que o navegador poderia executar desce como anexo genérico', async () => {
    const r = await responderArquivoEvidencia(
      gestao,
      api({ contentType: 'text/html' }),
      'c1',
      'e1',
    );
    expect(r.headers.get('content-type')).toBe('application/octet-stream');
    expect(r.headers.get('content-disposition')).toBe('attachment');
  });
  it('repassa 404, trata 401/403 como 403 e o resto como 502', async () => {
    const r404 = await responderArquivoEvidencia(gestao, api(new ApiError(404, 'x')), 'c1', 'e1');
    expect(r404.status).toBe(404);
    expect(await r404.text()).toBe('Evidência não encontrada.');
    const r403 = await responderArquivoEvidencia(
      gestao,
      api(new ApiError(403, 'Proibido')),
      'c',
      'e',
    );
    expect(r403.status).toBe(403);
    const r502 = await responderArquivoEvidencia(
      gestao,
      api(new ApiError(502, 'Não foi possível falar com a API. Ela está no ar?')),
      'c1',
      'e1',
    );
    expect(r502.status).toBe(502);
    expect(await r502.text()).toMatch(/falar com a API/);
  });
  it('relança erro inesperado', async () => {
    await expect(
      responderArquivoEvidencia(gestao, api(new Error('bug')), 'c1', 'e1'),
    ).rejects.toThrow('bug');
  });
});
