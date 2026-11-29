import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { AtalhoAssistente } from './atalho-assistente';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));

describe('AtalhoAssistente', () => {
  it('não desenha nada (só escuta o teclado no navegador)', () => {
    expect(renderToStaticMarkup(<AtalhoAssistente />)).toBe('');
  });
});
