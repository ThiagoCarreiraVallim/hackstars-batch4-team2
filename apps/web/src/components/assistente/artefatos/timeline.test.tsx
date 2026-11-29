import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TIMELINE } from '@/lib/assistente/__fixtures__/chat';
import { ArtefatoTimeline } from './timeline';

describe('ArtefatoTimeline', () => {
  it('eventos do mais recente para o mais antigo, no fuso de Cuiabá', () => {
    const html = renderToStaticMarkup(
      <ArtefatoTimeline artefato={TIMELINE} recorte={{ periodo: null }} destino={null} />,
    );
    expect(html).toContain('aria-label="Histórico do RQX1A23"');
    expect(html.indexOf('Liberado pela gestão')).toBeLessThan(
      html.indexOf('Bloqueado por checklist'),
    );
    // 15:30 UTC = 11:30 em Cuiabá
    expect(html).toContain('02/10 11:30');
    expect(html).toContain('liberacao');
  });

  it('sem eventos: aviso do Timeline', () => {
    const html = renderToStaticMarkup(
      <ArtefatoTimeline
        artefato={{ ...TIMELINE, events: [] }}
        recorte={{ periodo: null }}
        destino={null}
      />,
    );
    expect(html).toContain('Nenhum evento no período.');
  });
});
