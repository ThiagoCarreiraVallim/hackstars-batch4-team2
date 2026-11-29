import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { chamado } from '@/lib/chamados-api/__fixtures__/chamado';
import { ModalEvidencias } from './modal-evidencias';

describe('ModalEvidencias', () => {
  it('mostra o ícone com o nº de evidências e abre um Dialog (fechado no início)', () => {
    const html = renderToStaticMarkup(
      <ModalEvidencias
        chamado={chamado()}
        resumo="Pneu · TST-1A23 · aberto por Fulano Teste (WhatsApp)"
      />,
    );
    expect(html).toContain('aria-label="Evidências do OS-20261126-0007: 1"');
    expect(html).toContain('aria-haspopup="dialog"');
    expect(html).toContain('<svg');
    expect(html).toContain('>1</span>');
    // o conteúdo do Dialog só entra no portal depois do clique
    expect(html).not.toContain('Evidências · OS-20261126-0007');
  });
  it('zero evidências', () => {
    const html = renderToStaticMarkup(
      <ModalEvidencias chamado={chamado({ evidencias: [] })} resumo="x" />,
    );
    expect(html).toContain('Evidências do OS-20261126-0007: 0');
  });
});
