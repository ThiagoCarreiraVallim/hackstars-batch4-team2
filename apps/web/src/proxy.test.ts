import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import { COOKIE_FILTRO_GLOBAL, valorCookieFiltroGlobal } from './lib/filtro-global/estado';
import { rotaComFiltroGlobal } from './lib/filtro-global/rotas';
import { config, proxy } from './proxy';

const E1 = 'e1000000-0000-4000-8000-000000000001';
const valor = encodeURIComponent(valorCookieFiltroGlobal({ empresas: [E1] }));

function pedido(caminho: string, headers: Record<string, string> = {}, metodo = 'GET') {
  return new NextRequest(new URL(caminho, 'http://localhost:3000'), {
    method: metodo,
    headers: { cookie: `${COOKIE_FILTRO_GLOBAL}=${valor}`, ...headers },
  });
}

describe('proxy do filtro global', () => {
  it('abrir a tela sem filtro na URL redireciona com o filtro do cookie', () => {
    const r = proxy(pedido('/veiculos?busca=polo', { 'sec-fetch-dest': 'document' }));
    expect(r.status).toBe(307);
    expect(r.headers.get('location')).toBe(
      `http://localhost:3000/veiculos?busca=polo&empresa=${E1}`,
    );
  });

  it('URL com filtro, navegação do app ou POST seguem direto', () => {
    expect(proxy(pedido(`/painel?empresa=${E1}`)).headers.get('location')).toBeNull();
    expect(proxy(pedido('/painel', { rsc: '1' })).headers.get('location')).toBeNull();
    expect(proxy(pedido('/painel', {}, 'POST')).headers.get('location')).toBeNull();
    expect(proxy(pedido('/painel', { 'sec-fetch-dest': 'empty' })).status).toBe(200);
  });

  it('o matcher cobre as mesmas telas de rotaComFiltroGlobal', () => {
    for (const m of config.matcher) {
      expect(rotaComFiltroGlobal(m.replace(':indicador', 'total'))).toBe(true);
    }
  });
});
