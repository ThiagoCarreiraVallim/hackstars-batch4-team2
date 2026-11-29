import type { ConfirmacaoChat } from '@frota/domain';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CartaoConfirmacao } from './confirmacao';

const confirmacao: ConfirmacaoChat = {
  tipo: 'confirmacao',
  acoes: [
    {
      tool_call_id: 'c1',
      ferramenta: 'aprovar_checklists',
      titulo: 'Aprovar checklist',
      argumentos: { placas: ['RQX1A23'] },
      resumo: 'Aprovar o checklist de RQX1A23 (o veículo é liberado na hora)',
    },
  ],
  texto: 'Aprovar o checklist de RQX1A23. Confirma?',
};

describe('CartaoConfirmacao', () => {
  it('pendente: ações, pergunta e os botões Confirmar e Cancelar', () => {
    const html = renderToStaticMarkup(<CartaoConfirmacao confirmacao={confirmacao} />);
    expect(html).toContain('aria-label="Confirmação pendente"');
    expect(html).toContain('Aprovar checklist');
    expect(html).toContain('Confirma?');
    expect(html).toContain('Confirmar');
    expect(html).toContain('Cancelar');
    expect(html).not.toContain('disabled=""');
  });

  it('com turno no ar, botões desligados', () => {
    const html = renderToStaticMarkup(<CartaoConfirmacao confirmacao={confirmacao} ocupado />);
    expect(html.match(/disabled=""/g)).toHaveLength(2);
  });

  it('decidido: só o selo da decisão', () => {
    const sim = renderToStaticMarkup(
      <CartaoConfirmacao confirmacao={confirmacao} decisao="confirmado" />,
    );
    expect(sim).toContain('Você confirmou');
    expect(sim).not.toContain('>Cancelar<');
    const nao = renderToStaticMarkup(
      <CartaoConfirmacao confirmacao={confirmacao} decisao="cancelado" />,
    );
    expect(nao).toContain('Você cancelou');
  });
});
