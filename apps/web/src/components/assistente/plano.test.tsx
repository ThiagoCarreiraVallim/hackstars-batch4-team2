import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PlanoPassos } from './plano';

describe('PlanoPassos', () => {
  it('checklist com o status de cada passo para o leitor de tela', () => {
    const html = renderToStaticMarkup(
      <PlanoPassos
        passos={[
          { id: '1', title: 'Ler o gasto', status: 'done' },
          { id: '2', title: 'Comparar', status: 'running' },
          { id: '3', title: 'Resumir', status: 'pending' },
        ]}
      />,
    );
    expect(html).toContain('aria-label="Plano de passos"');
    expect(html).toContain('Ler o gasto<span class="sr-only"> (feito)</span>');
    expect(html).toContain('(em andamento)');
    expect(html).toContain('(a fazer)');
    expect(html).toContain('animate-spin');
    expect(html).toContain('motion-reduce:animate-none');
  });

  it('sem passos, nada', () => {
    expect(renderToStaticMarkup(<PlanoPassos passos={[]} />)).toBe('');
  });
});
