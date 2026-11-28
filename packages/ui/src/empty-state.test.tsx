import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { EmptyState } from './empty-state';

describe('EmptyState', () => {
  it('mostra título, descrição e ação', () => {
    const html = renderToStaticMarkup(
      <EmptyState titulo="Nada aqui" descricao="Importe um CSV" acao={<button>Importar</button>} />,
    );
    expect(html).toContain('Nada aqui');
    expect(html).toContain('Importe um CSV');
    expect(html).toContain('<button>Importar</button>');
  });

  it('só o título', () => {
    const html = renderToStaticMarkup(<EmptyState titulo="Vazio" />);
    expect(html.match(/<p/g)).toHaveLength(1);
  });
});
