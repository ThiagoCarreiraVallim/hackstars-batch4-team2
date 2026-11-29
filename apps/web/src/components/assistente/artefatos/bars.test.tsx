import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BARS } from '@/lib/assistente/__fixtures__/chat';
import { ArtefatoBars } from './bars';

const recorte = { periodo: 'out/2026' };

describe('ArtefatoBars', () => {
  it('gráfico com nome acessível, tabela alternativa e "Abrir no painel"', () => {
    const html = renderToStaticMarkup(
      <ArtefatoBars artefato={BARS} recorte={recorte} destino="/gastos/total" />,
    );
    expect(html).toContain('aria-label="Gasto por unidade"');
    expect(html).toContain('Ver como tabela');
    expect(html).toContain('R$ 2.500,50');
    expect(html).toContain('Abrir no painel');
  });

  it('muitas categorias: barras deitadas e aviso do corte', () => {
    const bars = Array.from({ length: 25 }, (_, i) => ({ label: `Unidade ${i}`, value: i * 100 }));
    const html = renderToStaticMarkup(
      <ArtefatoBars artefato={{ ...BARS, bars }} recorte={recorte} destino={null} />,
    );
    expect(html).toContain('O gráfico mostra 20; a tabela tem todas.');
  });

  it('sem barras: aviso sem gráfico nem tabela', () => {
    const html = renderToStaticMarkup(
      <ArtefatoBars artefato={{ ...BARS, bars: [] }} recorte={recorte} destino={null} />,
    );
    expect(html).toContain('Nada no período.');
    expect(html).not.toContain('Ver como tabela');
  });
});
