import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

let caminho = '/veiculos/QBX4F21';
vi.mock('next/navigation', () => ({ usePathname: () => caminho }));

const { ShellCampo, ShellGestao } = await import('./shells');

describe('shells', () => {
  it('gestão marca o item do caminho atual', () => {
    const html = renderToStaticMarkup(
      <ShellGestao
        nav={[
          { href: '/painel', rotulo: 'Painel' },
          { href: '/veiculos', rotulo: 'Veículos' },
        ]}
        topo={<span>Ana</span>}
      >
        <p>x</p>
      </ShellGestao>,
    );
    expect(html).toMatch(/<a(?=[^>]*href="\/veiculos")(?=[^>]*aria-current="page")/);
    expect(html).not.toMatch(/<a(?=[^>]*href="\/painel")(?=[^>]*aria-current)/);
    expect(html).toContain('Ana');
  });

  it('campo marca o item do caminho atual', () => {
    caminho = '/campo/checklist';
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
    expect(html).toMatch(/<a(?=[^>]*href="\/campo\/checklist")(?=[^>]*aria-current="page")/);
  });
});
