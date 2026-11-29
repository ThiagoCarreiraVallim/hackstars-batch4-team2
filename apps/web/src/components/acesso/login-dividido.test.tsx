import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LoginDividido } from './login-dividido';

describe('LoginDividido', () => {
  it('tem a marca, o título e o conteúdo à direita', () => {
    const html = renderToStaticMarkup(
      <LoginDividido>
        <p>formulário</p>
      </LoginDividido>,
    );
    expect(html).toContain('/marca/frotai-logo.png');
    expect(html).toContain('Gestão de frota com inteligência artificial.');
    expect(html).toContain('Inteligência que move negócios, reduz custos e acelera resultados.');
    expect(html).toContain('lg:grid-cols-2');
    expect(html).toContain('<p>formulário</p>');
  });
});
