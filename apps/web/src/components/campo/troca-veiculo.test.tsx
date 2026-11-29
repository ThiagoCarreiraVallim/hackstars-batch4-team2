import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('@/lib/campo/acoes', () => ({ trocarVeiculo: vi.fn() }));
const { TrocaVeiculo } = await import('./troca-veiculo');

const opcoes = [
  { id: 'a', rotulo: 'TST-1A23 · Picape' },
  { id: 'b', rotulo: 'TST-4B56 · Sedan · bloqueado' },
];

describe('TrocaVeiculo', () => {
  it('só aparece com 2 ou mais veículos', () => {
    expect(renderToStaticMarkup(<TrocaVeiculo opcoes={opcoes.slice(0, 1)} atual="a" />)).toBe('');
    const html = renderToStaticMarkup(<TrocaVeiculo opcoes={opcoes} atual="a" />);
    expect(html).toContain('aria-label="Trocar de veículo"');
    expect(html).toContain('h-11');
  });
});
