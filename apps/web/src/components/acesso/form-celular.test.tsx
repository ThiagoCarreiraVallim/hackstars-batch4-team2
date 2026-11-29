import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/acesso/acoes', () => ({ entrarComCelular: vi.fn() }));
const { FormCelular } = await import('./form-celular');

describe('FormCelular', () => {
  it('pede o celular, sem contas de demonstração nem senha', () => {
    const html = renderToStaticMarkup(<FormCelular />);
    expect(html).toContain('Use qualquer um dos seus celulares cadastrados.');
    expect(html).toContain('type="tel"');
    expect(html).toContain('inputMode="tel"');
    expect(html).toContain('autoComplete="username"');
    expect(html).toContain('Continuar');
    expect(html).toContain('Na próxima tela, digite a sua senha.');
    expect(html).toContain('Equipe administrativa: entrar com usuário');
    expect(html).toContain('href="/login"');
    expect(html).not.toMatch(/demo_|senha padrão/i);
    expect(html).not.toContain('type="password"');
  });
});
