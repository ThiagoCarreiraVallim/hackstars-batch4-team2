import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AppShell, PageHeader } from './app-shell';

const nav = [
  { href: '/painel', rotulo: 'Painel', icone: '▦' },
  { href: '/veiculos', rotulo: 'Veículos' },
];

describe('AppShell', () => {
  it('renderiza menu lateral, topo, conteúdo e aviso de simulado', () => {
    const html = renderToStaticMarkup(
      <AppShell nav={nav} ativo="/veiculos" topo={<span>Ana Ribeiro</span>}>
        <p>conteúdo</p>
      </AppShell>,
    );
    expect(html).toContain('aria-label="Menu principal"');
    expect(html).toContain('w-66');
    expect(html).toContain('Ana Ribeiro');
    expect(html).toContain('id="conteudo"');
    expect(html).toContain('protótipo · dados simulados');
    expect(html).toContain('Pular para o conteúdo');
    // ativo nos dois menus (lateral e compacto)
    expect(html.match(/aria-current="page"/g)).toHaveLength(2);
  });

  it('sem aviso quando não simulado', () => {
    const html = renderToStaticMarkup(
      <AppShell nav={nav} simulado={false}>
        x
      </AppShell>,
    );
    expect(html).not.toContain('dados simulados');
  });
});

describe('PageHeader', () => {
  it('mostra h1, subtítulo e ações', () => {
    const html = renderToStaticMarkup(
      <PageHeader titulo="Painel da frota" subtitulo="130 veículos" acoes={<button>a</button>} />,
    );
    expect(html).toContain('<h1');
    expect(html).toContain('130 veículos');
    expect(html).toContain('<button>a</button>');
  });
});
