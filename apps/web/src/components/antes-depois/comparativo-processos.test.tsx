import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { processoPorId } from '@/lib/antes-depois/processos';
import { ComparativoProcessos } from './comparativo-processos';

describe('ComparativoProcessos', () => {
  it('passos de hoje e com a FrotAI, marcado como estimativa simulada', () => {
    const html = renderToStaticMarkup(
      <ComparativoProcessos processo={processoPorId('checklist')} />,
    );
    expect(html).toContain('Como cada processo muda');
    expect(html.toLowerCase()).not.toContain('simulad');
    expect(html).toContain('Imprimir a folha A4 do checklist');
    expect(html).toContain('Com a FrotAI');
    expect(html).toContain('cobertura acima de 90%');
    expect(html).toContain('aria-current="page"');
    expect(html).toContain('href="/antes-depois?processo=fechamento"');
  });
});
