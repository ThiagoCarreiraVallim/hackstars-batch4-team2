import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Alerta, CardCarregando, ErroCard } from './estados';

describe('estados do /campo', () => {
  it('carregando com Skeleton', () => {
    const html = renderToStaticMarkup(<CardCarregando linhas={2} />);
    expect(html).toContain('aria-busy="true"');
    expect(html.match(/data-slot="skeleton"/g)).toHaveLength(3);
  });

  it('erro de API e 403', () => {
    expect(renderToStaticMarkup(<ErroCard secao="a cota do mês" />)).toContain(
      'Não foi possível carregar a cota do mês. Tente de novo.',
    );
    expect(renderToStaticMarkup(<ErroCard secao="x" proibido />)).toContain(
      'Seu perfil não pode ver isto.',
    );
  });

  it('alerta crítico é role=alert; os outros, status', () => {
    expect(renderToStaticMarkup(<Alerta tom="critico">x</Alerta>)).toContain('role="alert"');
    expect(renderToStaticMarkup(<Alerta tom="ok">x</Alerta>)).toContain('role="status"');
  });
});
