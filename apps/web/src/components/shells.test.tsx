import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

const caminho = '/campo/checklist';
vi.mock('next/navigation', () => ({ usePathname: () => caminho }));

const { ShellCampo } = await import('./shells');

describe('ShellCampo', () => {
  it('mostra a marca FrotAI e marca o item do caminho atual', () => {
    const html = renderToStaticMarkup(
      <ShellCampo
        nav={[
          { href: '/campo', rotulo: 'Início' },
          { href: '/campo/checklist', rotulo: 'Checklist' },
        ]}
      >
        <p>y</p>
      </ShellCampo>,
    );
    expect(html).toContain('FrotAI');
    expect(html).toContain('frotai-icone.png');
    expect(html).toMatch(/<a(?=[^>]*href="\/campo\/checklist")(?=[^>]*aria-current="page")/);
  });
});
