import { describe, expect, it, vi } from 'vitest';
import { sessaoSimulada } from '../sessao';
import { ConfigWhatsappError, type AdaptadorWhatsapp } from './adaptador';
import { EvolutionErro } from './evolution';
import { executarAcaoWhatsapp } from './servico';

const status = {
  modo: 'mock' as const,
  instancia: 'i',
  estado: 'desconectado' as const,
  numero: null,
  nome: null,
};

function adaptadorFalso(): AdaptadorWhatsapp & Record<string, ReturnType<typeof vi.fn>> {
  return {
    status: vi.fn(async () => status),
    gerarQr: vi.fn(async () => ({ imagem: 'data:x', expiraEm: '2026-01-01T00:00:00.000Z' })),
    desconectar: vi.fn(async () => undefined),
  };
}

const gestora = sessaoSimulada('gestao_frota', {});

describe('executarAcaoWhatsapp', () => {
  it('sem sessão: 401; papel sem permissão: 403 (checado no servidor)', async () => {
    const a = adaptadorFalso();
    expect((await executarAcaoWhatsapp('status', null, () => a)).status).toBe(401);
    for (const papel of ['condutor', 'diretoria', 'financeiro', 'gestor_filial']) {
      const r = await executarAcaoWhatsapp('conectar', sessaoSimulada(papel, {}), () => a);
      expect(r.status).toBe(403);
    }
    expect(a.gerarQr).not.toHaveBeenCalled();
  });

  it('status, conectar e desconectar', async () => {
    const a = adaptadorFalso();
    const s = await executarAcaoWhatsapp('status', gestora, () => a);
    expect(await s.json()).toEqual({ status });

    const c = await executarAcaoWhatsapp('conectar', sessaoSimulada('admin_ti', {}), () => a);
    expect(await c.json()).toMatchObject({ qr: { imagem: 'data:x' }, status });

    await executarAcaoWhatsapp('desconectar', gestora, () => a);
    expect(a.desconectar).toHaveBeenCalledOnce();
  });

  it('erros de config e da Evolution viram 502 com mensagem; o resto, 500 genérico', async () => {
    const erro = (e: Error) => () => {
      throw e;
    };
    const r1 = await executarAcaoWhatsapp(
      'status',
      gestora,
      erro(new ConfigWhatsappError(['EVOLUTION_API_KEY'])),
    );
    expect(r1.status).toBe(502);
    expect((await r1.json()).erro).toContain('EVOLUTION_API_KEY');

    const r2 = await executarAcaoWhatsapp('status', gestora, erro(new EvolutionErro('fora do ar')));
    expect(r2.status).toBe(502);

    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const r3 = await executarAcaoWhatsapp('status', gestora, erro(new Error('segredo interno')));
    expect(r3.status).toBe(500);
    expect((await r3.json()).erro).not.toContain('segredo');
    spy.mockRestore();
  });
});
