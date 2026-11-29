import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { MENU_CAMPO } from '@/lib/navegacao';

vi.mock('next/navigation', () => ({ usePathname: () => '/campo/postos' }));
const { AbasCampo } = await import('./abas-campo');

describe('AbasCampo', () => {
  it('5 abas com link e o item atual marcado', () => {
    const html = renderToStaticMarkup(<AbasCampo itens={MENU_CAMPO} travado={false} />);
    for (const r of ['Início', 'Checklist', 'Postos', 'Chamados', 'Cadastro'])
      expect(html).toContain(r);
    expect(html).toMatch(/<a(?=[^>]*href="\/campo\/postos")(?=[^>]*aria-current="page")/);
    expect(html).not.toContain('Peguei');
    expect(html).toContain('min-h-16');
  });

  it('travado: Postos, Chamados e Cadastro sem link, com cadeado e title', () => {
    const html = renderToStaticMarkup(<AbasCampo itens={MENU_CAMPO} travado />);
    expect(html).not.toContain('href="/campo/postos"');
    expect(html).not.toContain('href="/campo/cadastro"');
    expect(html).toContain('href="/campo/checklist"');
    expect(html.match(/title="Bloqueado até o checklist ser aprovado"/g)).toHaveLength(3);
    expect(html).toContain('aria-disabled="true"');
  });
});
