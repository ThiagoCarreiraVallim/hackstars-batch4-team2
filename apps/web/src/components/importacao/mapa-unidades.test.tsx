import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { filial } from '@/lib/importacao-api/__fixtures__/respostas';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('@/lib/acoes-importacao', () => ({ salvarCidadeFilial: vi.fn() }));

const { MapaUnidades } = await import('./mapa-unidades');

describe('MapaUnidades', () => {
  it('editável para veiculos:editar: Input da cidade, Select de UF e Salvar', () => {
    const html = renderToStaticMarkup(<MapaUnidades filiais={[filial]} podeEditar />);
    expect(html).toContain('Unidade do Prime');
    expect(html).toContain('X01 - SERVICOS');
    expect(html).toContain('aria-label="Cidade de X01 - SERVICOS"');
    expect(html).toContain('value="Não informada"');
    expect(html).toContain('aria-label="UF de X01 - SERVICOS"');
    expect(html).toContain('MT');
    expect(html).toContain('Salvar');
    // nada mudou ainda: Salvar desabilitado
    expect(/<button[^>]*disabled=""[^>]*>Salvar<\/button>/.test(html)).toBe(true);
  });

  it('só leitura sem permissão', () => {
    const html = renderToStaticMarkup(<MapaUnidades filiais={[filial]} podeEditar={false} />);
    expect(html).toContain('Não informada');
    expect(html).not.toContain('<input');
    expect(html).not.toContain('Salvar');
  });

  it('usa o nome quando a filial não tem unidade do Prime; vazio e erro', () => {
    const html = renderToStaticMarkup(
      <MapaUnidades
        filiais={[{ ...filial, nome: 'Sede', unidadePrime: null }]}
        podeEditar={false}
      />,
    );
    expect(html).toContain('Sede');
    expect(renderToStaticMarkup(<MapaUnidades filiais={[]} podeEditar />)).toContain(
      'Nenhuma filial cadastrada.',
    );
    const erro = renderToStaticMarkup(
      <MapaUnidades filiais={[]} podeEditar erro="Sem acesso às filiais." />,
    );
    expect(erro).toContain('role="alert"');
    expect(erro).toContain('Sem acesso às filiais.');
  });
});
