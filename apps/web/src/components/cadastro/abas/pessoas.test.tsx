import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import {
  filiais,
  listaPessoas,
  setores,
  setoresGestor,
} from '@/lib/cadastro/__fixtures__/cadastro';
import type { CadastroApi } from '@/lib/cadastro/api';

vi.mock('@/lib/cadastro/acoes', () => ({}));
const { AbaPessoas, TabelaPessoas } = await import('./pessoas');

function api(falhar = false) {
  return {
    pessoas: vi.fn(async () => {
      if (falhar) throw new Error('x');
      return listaPessoas;
    }),
    filiais: vi.fn(async () => filiais),
    setores: vi.fn(async () => setores),
    setoresGestor: vi.fn(async () => setoresGestor),
  } as unknown as CadastroApi & { pessoas: ReturnType<typeof vi.fn> };
}

describe('aba Pessoas', () => {
  it('tabela com nível, celular mascarado, badges e Corrigir', () => {
    const html = renderToStaticMarkup(
      <TabelaPessoas lista={listaPessoas} filiais={filiais} setores={setores} />,
    );
    expect(html).toContain('João Simulado');
    expect(html).toContain('Operação');
    expect(html).toContain('(65) •••••-0001');
    expect(html).toContain('sem celular');
    expect(html).toContain('vencida');
    expect(html).toContain('Corrigir');
  });

  it('lê filtros da URL, mostra o contador e cai no erro amigável', async () => {
    const a = api();
    const html = renderToStaticMarkup(
      await AbaPessoas({ api: a, busca: { busca: ' jo ', pendencia: 'cnh_vencida', pagina: '2' } }),
    );
    expect(a.pessoas).toHaveBeenCalledWith({ busca: 'jo', pendencia: 'cnh_vencida', pagina: 2 });
    expect(html).toContain('pessoas com');
    expect(html).toContain('1 sem celular');
    const erro = renderToStaticMarkup(
      await AbaPessoas({ api: api(true), busca: { pendencia: 'x' } }),
    );
    expect(erro).toContain('Não foi possível carregar. Tente de novo.');
  });

  it('lista vazia', async () => {
    const a = api();
    a.pessoas.mockResolvedValueOnce({ ...listaPessoas, itens: [], total: 0 });
    const html = renderToStaticMarkup(await AbaPessoas({ api: a, busca: {} }));
    expect(html).toContain('Nenhuma pessoa com esses filtros.');
  });
});
