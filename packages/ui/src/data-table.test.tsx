import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DataTable, type Coluna } from './data-table';

interface L {
  id: string;
  placa: string;
  km: number;
}
const colunas: Coluna<L>[] = [
  { chave: 'placa', titulo: 'Placa', render: (l) => l.placa },
  { chave: 'km', titulo: 'Km', render: (l) => l.km, alinhar: 'direita' },
];

describe('DataTable', () => {
  it('usa o Table do shadcn com cabeçalho, linhas e legenda escondida', () => {
    const html = renderToStaticMarkup(
      <DataTable
        colunas={colunas}
        linhas={[{ id: '1', placa: 'QBX4F21', km: 10 }]}
        chaveLinha={(l) => l.id}
        legenda="Veículos"
      />,
    );
    expect(html).toContain('data-slot="table"');
    expect(html).toMatch(/<caption[^>]*sr-only[^>]*>Veículos<\/caption>/);
    expect(html).toContain('scope="col"');
    expect(html).toContain('QBX4F21');
    expect(html).toContain('text-right tabular-nums');
  });

  it('mostra mensagem quando vazia e legenda visível', () => {
    const html = renderToStaticMarkup(
      <DataTable
        colunas={colunas}
        linhas={[]}
        chaveLinha={(l) => l.id}
        legenda="Veículos"
        legendaVisivel
        vazio="Sem veículos"
      />,
    );
    expect(html).toContain('colSpan="2"');
    expect(html).toContain('Sem veículos');
    expect(html).not.toContain('sr-only');
  });
});
