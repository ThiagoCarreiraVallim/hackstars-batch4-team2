import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/cadastro/filiais-postos-acoes', () => ({ acaoCorrigirFilial: vi.fn() }));

const { AbaFiliais } = await import('./aba-filiais');

describe('AbaFiliais', () => {
  it('mostra empresa, nome, cidade, "a confirmar" e Corrigir', () => {
    const html = renderToStaticMarkup(
      <AbaFiliais
        empresas={[{ id: 'e1', nome: 'Amazônia Máquinas' }]}
        filiais={[
          { id: 'f1', empresaId: 'e1', nome: 'Sinop', cidade: 'Sinop', uf: 'MT' },
          {
            id: 'f2',
            empresaId: null,
            nome: 'SNP01 - SERVICOS',
            cidade: 'Não informada',
            uf: 'MT',
          },
        ]}
      />,
    );
    expect(html).toContain('Amazônia Máquinas');
    expect(html).toContain('SNP01 - SERVICOS');
    expect(html.match(/a confirmar/g)).toHaveLength(1);
    expect(html.match(/Corrigir/g)).toHaveLength(2);
    expect(html).toContain('Unidade = filial.');
  });
});
