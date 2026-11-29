import { SidebarProvider } from '@frota/ui';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/acoes-sessao', () => ({ sair: vi.fn() }));
const { NavUser, iniciais } = await import('./nav-user');

describe('iniciais', () => {
  it('primeira e última palavra', () => {
    expect(iniciais('Ana Ribeiro')).toBe('AR');
    expect(iniciais('  joão da silva ')).toBe('JS');
    expect(iniciais('Oficina')).toBe('O');
    expect(iniciais('')).toBe('?');
  });
});

describe('NavUser', () => {
  it('mostra nome, papel e abre o menu da conta', () => {
    const html = renderToStaticMarkup(
      <SidebarProvider>
        <NavUser usuario={{ nome: 'Lucas Ferraz', papel: 'Administrador de TI' }} />
      </SidebarProvider>,
    );
    expect(html).toContain('Lucas Ferraz');
    expect(html).toContain('Administrador de TI');
    expect(html).toContain('aria-label="Conta de Lucas Ferraz"');
    expect(html).toContain('aria-haspopup="menu"');
    expect(html).toContain('>LF<');
  });

  it('compacto (pé do trilho) mostra só o avatar, com o nome no rótulo do botão', () => {
    const html = renderToStaticMarkup(
      <SidebarProvider>
        <NavUser usuario={{ nome: 'Lucas Ferraz', papel: 'Administrador de TI' }} compacto />
      </SidebarProvider>,
    );
    expect(html).toContain('aria-label="Conta de Lucas Ferraz"');
    expect(html).toContain('>LF<');
    expect(html).not.toContain('Administrador de TI');
  });
});
