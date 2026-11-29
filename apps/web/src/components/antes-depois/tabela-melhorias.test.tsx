import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { indicadores } from '@/lib/antes-depois/__fixtures__/indicadores';
import { TabelaMelhorias } from './tabela-melhorias';

describe('TabelaMelhorias', () => {
  it('medidos ao vivo e metas fixas, com período e rodapé', () => {
    const html = renderToStaticMarkup(<TabelaMelhorias indicadores={indicadores()} />);
    expect(html).toContain('O que melhorou desde que a FrotAI entrou');
    expect(html).toContain('Antes (papel e planilha)');
    expect(html).toContain('Depois (FrotAI)');
    expect(html).toContain('<strong>112 de 137 hoje</strong>');
    expect(html).toContain('>Medido<');
    expect(html).toContain('>Meta<');
    expect(html).toContain('piloto de 30 dias');
    expect(html).toContain('Chamados de 29/10/2026 a 28/11/2026');
  });

  it('sem etiqueta de dado simulado (#88), mesmo com simulado = true', () => {
    const html = renderToStaticMarkup(<TabelaMelhorias indicadores={indicadores()} />);
    expect(html.toLowerCase()).not.toContain('simulad');
  });
});
