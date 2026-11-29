import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LIST, UUID_VEICULO } from '@/lib/assistente/__fixtures__/chat';
import { ArtefatoList } from './list';

describe('ArtefatoList', () => {
  it('itens com selo, campos, link para a ficha e corte', () => {
    const html = renderToStaticMarkup(
      <ArtefatoList
        artefato={LIST}
        recorte={{ periodo: null }}
        destino="/veiculos"
        linkDoItem={(id) => (id ? `/veiculos/${id}` : null)}
      />,
    );
    expect(html).toContain(`href="/veiculos/${UUID_VEICULO}"`);
    expect(html).toContain('Abrir a ficha');
    expect(html).toContain('data-variant="critico"');
    expect(html).toContain('Bloqueado');
    expect(html).toContain('data-variant="ok"');
    expect(html).toContain('Km no mês');
    expect(html).toContain('1.520 km');
    expect(html).toContain('Mostrando 2 de 5.');
    expect(html).toContain('min-h-11');
  });

  it('sem link e sem itens', () => {
    const semLink = renderToStaticMarkup(
      <ArtefatoList
        artefato={{ ...LIST, items: [{ title: 'X', fields: [{ label: 'Obs', value: null }] }] }}
        recorte={{ periodo: null }}
        destino={null}
      />,
    );
    expect(semLink).not.toContain('Abrir a ficha');
    expect(semLink).toContain('—');
    const vazio = renderToStaticMarkup(
      <ArtefatoList artefato={{ ...LIST, items: [] }} recorte={{ periodo: null }} destino={null} />,
    );
    expect(vazio).toContain('Nenhum item.');
  });
});
