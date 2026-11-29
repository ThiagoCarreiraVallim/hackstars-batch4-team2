import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { EstadoVazio } from './estado-vazio';

describe('EstadoVazio', () => {
  it('mostra título, descrição, ação e ícone decorativo', () => {
    const html = renderToStaticMarkup(
      <EstadoVazio
        titulo="Nada aqui"
        descricao="Importe um CSV"
        acao={<button>Importar</button>}
      />,
    );
    expect(html).toContain('Nada aqui');
    expect(html).toContain('Importe um CSV');
    expect(html).toContain('<button>Importar</button>');
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('<svg');
  });

  it('só o título', () => {
    const html = renderToStaticMarkup(<EstadoVazio titulo="Vazio" icone="!" />);
    expect(html.match(/<p/g)).toHaveLength(1);
    expect(html).not.toContain('<svg');
  });
});
