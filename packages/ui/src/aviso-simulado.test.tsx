import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AvisoSimulado } from './aviso-simulado';

describe('AvisoSimulado', () => {
  it('selo padrão', () => {
    const html = renderToStaticMarkup(<AvisoSimulado />);
    expect(html).toContain('protótipo · dados simulados');
    expect(html).toContain('bg-accent');
    expect(html).toContain('text-ink');
  });

  it('faixa com texto próprio e role note', () => {
    const html = renderToStaticMarkup(<AvisoSimulado variante="faixa" texto="Valores simulados" />);
    expect(html).toContain('role="note"');
    expect(html).toContain('Valores simulados');
  });
});
