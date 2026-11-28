import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Timeline } from './timeline';

describe('Timeline', () => {
  it('renderiza lista ordenada com eventos e tom', () => {
    const html = renderToStaticMarkup(
      <Timeline
        rotulo="Eventos"
        itens={[
          {
            id: '1',
            quando: '28/11 07:10',
            titulo: 'Abastecimento bloqueado',
            tipo: 'F04',
            detalhe: 'Checklist vencido',
            rodape: 'Prime API',
            tom: 'critico',
          },
        ]}
      />,
    );
    expect(html).toContain('<ol aria-label="Eventos"');
    expect(html).toContain('bg-critico');
    expect(html).toContain('Checklist vencido');
    expect(html).toContain('Prime API');
  });

  it('mostra mensagem quando vazia', () => {
    expect(renderToStaticMarkup(<Timeline rotulo="x" itens={[]} />)).toContain(
      'Nenhum evento no período.',
    );
  });
});
