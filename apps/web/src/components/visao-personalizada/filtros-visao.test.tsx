import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { configTeste } from '@/lib/visao-personalizada/__fixtures__/dados';
import { FiltrosVisao, alternarValor, resumoFiltro, type EstadoValores } from './filtros-visao';

const valores = [
  { chave: 'a', rotulo: 'Alfa' },
  { chave: 'b', rotulo: 'Beta' },
  { chave: 'c', rotulo: 'Gama' },
];

describe('resumoFiltro e alternarValor', () => {
  it('"todos", "nenhum", "N de M" e "N marcados" sem a lista', () => {
    expect(resumoFiltro(undefined, valores)).toBe('todos');
    expect(resumoFiltro([], valores)).toBe('nenhum');
    expect(resumoFiltro(['a', 'c'], valores)).toBe('2 de 3');
    expect(resumoFiltro(['a'], 'carregando')).toBe('1 marcados');
  });

  it('desmarcar de "todos" deixa a lista sem ele; marcar tudo volta a "todos"', () => {
    expect(alternarValor(undefined, 'b', valores)).toEqual(['a', 'c']);
    expect(alternarValor(['a', 'c'], 'b', valores)).toBeUndefined();
    expect(alternarValor([], 'a', valores)).toEqual(['a']);
    expect(alternarValor(['a'], 'a', valores)).toEqual([]);
  });
});

describe('FiltrosVisao', () => {
  const props = (estado: (d: string) => EstadoValores) => ({
    config: configTeste({ filtros: { empresa: ['a'] } }),
    dimensoes: ['mes', 'empresa', 'cidade', 'categoria'] as const,
    valores: estado as never,
    onAbrir: vi.fn(),
    onChange: vi.fn(),
  });

  it('uma seção por dimensão com resumo, Todos/Nenhum e checkboxes', () => {
    const html = renderToStaticMarkup(
      <FiltrosVisao
        {...props((d) => (d === 'empresa' ? valores : undefined))}
        dimensoes={['mes', 'empresa']}
        abertasInicial={['empresa']}
      />,
    );
    expect(html).toContain('Marque o que entra e desmarque o que sai, como numa tabela dinâmica.');
    expect(html).toContain('Limpar filtros');
    expect(html).toContain('Mês');
    expect(html).toContain('1 de 3');
    expect(html).toContain('>Todos<');
    expect(html).toContain('>Nenhum<');
    expect(html.match(/role="checkbox"/g)).toHaveLength(3);
    expect(html.match(/aria-checked="true"/g)).toHaveLength(1);
    expect(html).not.toContain('Buscar em');
  });

  it('busca com mais de 15 valores; carregando e erro', () => {
    const muitos = Array.from({ length: 16 }, (_, i) => ({ chave: `v${i}`, rotulo: `V${i}` }));
    const html = renderToStaticMarkup(
      <FiltrosVisao
        {...props((d) => (d === 'cidade' ? muitos : d === 'mes' ? 'carregando' : 'erro'))}
        dimensoes={['mes', 'cidade', 'categoria']}
        abertasInicial={['mes', 'cidade', 'categoria']}
      />,
    );
    expect(html).toContain('aria-label="Buscar em Cidade"');
    expect(html).toContain('aria-label="Carregando valores de Mês"');
    expect(html).toContain('Não foi possível carregar os valores.');
  });

  it('sem filtro nenhum, "Limpar filtros" fica desligado; lista vazia avisa', () => {
    const html = renderToStaticMarkup(
      <FiltrosVisao
        {...props(() => [])}
        config={configTeste()}
        dimensoes={['cidade']}
        abertasInicial={['cidade']}
      />,
    );
    expect(html).toMatch(/disabled=""[^>]*>Limpar filtros/);
    expect(html).toContain('Sem valores no período.');
  });
});
