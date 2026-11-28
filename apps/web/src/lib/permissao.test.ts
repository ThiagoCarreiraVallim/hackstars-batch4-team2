import { describe, expect, it, vi } from 'vitest';
import type * as modSessao from './sessao';
import { sessaoSimulada } from './sessao';

let sessao: ReturnType<typeof sessaoSimulada> | null = null;
vi.mock('./sessao', async (orig) => ({
  ...(await orig<typeof modSessao>()),
  obterSessao: async () => sessao,
}));
const { exigirEscopo } = await import('./permissao');

describe('exigirEscopo', () => {
  it('permite pelo papel e nega sem sessão', async () => {
    sessao = sessaoSimulada('diretoria', {});
    expect((await exigirEscopo('painel:ler')).permitido).toBe(true);
    expect((await exigirEscopo('chamados:gerir')).permitido).toBe(false);
    sessao = null;
    expect(await exigirEscopo('painel:ler')).toEqual({ sessao: null, permitido: false });
  });
});
