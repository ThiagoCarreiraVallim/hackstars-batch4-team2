import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { checklist } from '@/lib/campo/__fixtures__/campo';
import { CardManutencao, CardUltimosChecklists } from './card-manutencao';

describe('CardManutencao', () => {
  it('mostra a revisão e o texto', () => {
    const html = renderToStaticMarkup(
      <CardManutencao manutencao={{ descricao: 'Revisão 90 mil', texto: 'Faltam 5.710 km.' }} />,
    );
    expect(html).toContain('Previsão de manutenção');
    expect(html).toContain('Revisão 90 mil');
    expect(html).toContain('Faltam 5.710 km.');
  });
});

describe('CardUltimosChecklists', () => {
  it('data, km e badge da revisão; vazio', () => {
    const html = renderToStaticMarkup(
      <CardUltimosChecklists checklists={[checklist(1), checklist(2, 'recusado')]} />,
    );
    expect(html).toContain('21/11 · 83.700 km');
    expect(html).toContain('Feito');
    expect(html).toContain('Recusado');
    expect(renderToStaticMarkup(<CardUltimosChecklists checklists={[]} />)).toContain(
      'Nenhum checklist ainda.',
    );
  });
});
