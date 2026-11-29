import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));

const { AtualizarSozinho } = await import('./atualizar-sozinho');

describe('AtualizarSozinho', () => {
  it('não desenha nada no servidor nem atualiza antes de montar', () => {
    expect(renderToStaticMarkup(<AtualizarSozinho segundos={60} />)).toBe('');
    expect(refresh).not.toHaveBeenCalled();
  });
});
