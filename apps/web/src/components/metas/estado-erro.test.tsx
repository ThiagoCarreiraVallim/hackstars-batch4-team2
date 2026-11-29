import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Carregando } from './carregando';
import { EstadoErro } from './estado-erro';

describe('estados de erro e carregando', () => {
  it('erro: mensagem, detalhe e botão de tentar de novo', () => {
    const html = renderToStaticMarkup(<EstadoErro href="/metas?periodo=3m" detalhe="API fora" />);
    expect(html).toContain('Não foi possível carregar. Tente de novo.');
    expect(html).toContain('API fora');
    expect(html).toContain('href="/metas?periodo=3m"');
    expect(html).toContain('role="alert"');
  });

  it('carregando: esqueletos com status acessível', () => {
    const html = renderToStaticMarkup(<Carregando cards={2} />);
    expect(html).toContain('role="status"');
    expect(html.match(/data-slot="skeleton"/g)!.length).toBeGreaterThanOrEqual(5);
  });
});
