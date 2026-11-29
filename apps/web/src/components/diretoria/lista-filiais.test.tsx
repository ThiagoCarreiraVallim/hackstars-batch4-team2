import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { RESUMO } from '@/lib/metas/__fixtures__/respostas';
import { resumoSchema } from '@/lib/diretoria/api';
import { ListaFiliais } from './lista-filiais';

const r = resumoSchema.parse(RESUMO);

describe('ListaFiliais', () => {
  it('posição, cidade, empresa, relação com a meta e nota; clique filtra a filial', () => {
    const html = renderToStaticMarkup(
      <ListaFiliais
        titulo="As 3 piores filiais"
        itens={r.piores}
        href={(f) => `/diretoria?filial=${f}`}
      />,
    );
    expect(html).toContain('As 3 piores filiais');
    expect(html).toContain('2º');
    expect(html).toContain('Beta');
    expect(html).toContain('R$ 8,4 mil acima da meta');
    expect(html).toContain('nota 50');
    expect(html).toContain(`href="/diretoria?filial=${r.piores[0]!.filialId}"`);
  });

  it('vazia mostra o texto', () => {
    expect(
      renderToStaticMarkup(<ListaFiliais titulo="x" itens={[]} href={(f) => f} vazio="Nada." />),
    ).toContain('Nada.');
  });
});
