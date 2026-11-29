import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CarregandoFicha, CarregandoLista, ErroApi } from './estados';

describe('estados das telas de veículos', () => {
  it('erro da API com "Tentar de novo" para a mesma URL', () => {
    const html = renderToStaticMarkup(<ErroApi mensagem="API fora." href="/veiculos?busca=polo" />);
    expect(html).toContain('role="alert"');
    expect(html).toContain('API fora.');
    expect(html).toContain('Tentar de novo');
    expect(html).toContain('href="/veiculos?busca=polo"');
  });

  it('carregando com Skeleton', () => {
    expect(renderToStaticMarkup(<CarregandoLista />)).toContain('aria-busy="true"');
    expect(renderToStaticMarkup(<CarregandoFicha />)).toContain('Carregando a ficha do veículo');
  });
});
