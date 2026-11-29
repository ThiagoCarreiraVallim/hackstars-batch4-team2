import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { atalhosPeriodo, mesesSelecionaveis } from '@/lib/painel/periodo';
import { AGORA } from '@/lib/visao-personalizada/__fixtures__/dados';
import { PeriodoVisao } from './periodo-visao';

describe('PeriodoVisao', () => {
  it('só o período: atalhos (o ativo marcado) e de/até', () => {
    const atalhos = atalhosPeriodo(AGORA);
    const html = renderToStaticMarkup(
      <PeriodoVisao
        periodo={{ de: atalhos[0]!.de, ate: atalhos[0]!.ate }}
        atalhos={atalhos}
        meses={mesesSelecionaveis(AGORA)}
        onChange={vi.fn()}
      />,
    );
    expect(html).toContain('role="search"');
    expect(html).toMatch(/aria-pressed="true"[^>]*>12 meses completos</);
    expect(html).toContain('for="visao-de"');
    expect(html).toContain('for="visao-ate"');
    expect(html).not.toContain('Empresa');
  });

  it('período fora da lista de meses continua selecionável', () => {
    const html = renderToStaticMarkup(
      <PeriodoVisao
        periodo={{ de: '2020-01', ate: '2020-02' }}
        atalhos={atalhosPeriodo(AGORA)}
        meses={mesesSelecionaveis(AGORA)}
        onChange={vi.fn()}
      />,
    );
    expect(html).not.toContain('aria-pressed="true"');
  });
});
