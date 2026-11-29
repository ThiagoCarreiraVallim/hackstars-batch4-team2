import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ListaErros } from './lista-erros';

describe('ListaErros', () => {
  it('lista os erros com role=alert; vazio não renderiza', () => {
    const html = renderToStaticMarkup(
      <ListaErros erros={['Informe o nome.', 'Escolha a filial.']} />,
    );
    expect(html).toContain('role="alert"');
    expect(html).toContain('<li>Informe o nome.</li>');
    expect(renderToStaticMarkup(<ListaErros />)).toBe('');
  });
});
