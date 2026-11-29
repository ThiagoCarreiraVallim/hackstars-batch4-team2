import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { filiais, listaVeiculos, setores } from '@/lib/cadastro/__fixtures__/cadastro';
import type { CadastroApi } from '@/lib/cadastro/api';

vi.mock('@/lib/cadastro/acoes', () => ({}));
const { AbaVeiculos, TabelaVeiculos } = await import('./veiculos');

function api(falhar = false) {
  return {
    veiculos: vi.fn(async () => {
      if (falhar) throw new Error('x');
      return listaVeiculos;
    }),
    filiais: vi.fn(async () => filiais),
    setores: vi.fn(async () => setores),
  } as unknown as CadastroApi & { veiculos: ReturnType<typeof vi.fn> };
}

describe('aba Veículos', () => {
  it('tabela com frota, hodômetro, CRLV e Baixar CRLV', () => {
    const html = renderToStaticMarkup(
      <TabelaVeiculos lista={listaVeiculos} filiais={filiais} setores={setores} />,
    );
    expect(html).toContain('ABC-1D23');
    expect(html).toContain('Locado');
    expect(html).toContain('Próprio');
    expect(html).toContain('liberado · até 10/2027');
    expect(html).toContain('não liberado');
    expect(html).toContain(`href="/veiculos/${listaVeiculos.itens[0]!.id}/crlv"`);
  });

  it('carrega com busca e paginação; erro amigável', async () => {
    const a = api();
    const html = renderToStaticMarkup(await AbaVeiculos({ api: a, busca: { busca: 'abc' } }));
    expect(a.veiculos).toHaveBeenCalledWith({ busca: 'abc', pagina: 1 });
    expect(html).toContain('30 veículos');
    expect(html).toContain('Página 1 de 2');
    const erro = renderToStaticMarkup(await AbaVeiculos({ api: api(true), busca: {} }));
    expect(erro).toContain('Não foi possível carregar. Tente de novo.');
  });

  it('lista vazia', async () => {
    const a = api();
    a.veiculos.mockResolvedValueOnce({ ...listaVeiculos, itens: [], total: 0 });
    expect(renderToStaticMarkup(await AbaVeiculos({ api: a, busca: {} }))).toContain(
      'Nenhum veículo com esses filtros.',
    );
  });
});
