import { describe, expect, it } from 'vitest';
import { valorCookieFiltroGlobal } from './estado';
import {
  destinoComFiltroRestaurado,
  ehNavegacaoDeDocumento,
  filtroParaSincronizar,
  rotaComFiltroGlobal,
} from './rotas';

const E1 = 'e1000000-0000-4000-8000-000000000001';
const D1 = 'd1000000-0000-4000-8000-000000000001';
const cookie = valorCookieFiltroGlobal({ empresas: [E1], departamento: D1 });

describe('rotas do filtro global', () => {
  it('telas que filtram por empresa, unidade e setor', () => {
    for (const r of [
      '/painel',
      '/painel/economia',
      '/gastos/total',
      '/bloqueios',
      '/metas',
      '/filiais-nota',
      '/diretoria',
      '/diretoria/ranking/',
      '/veiculos',
      '/chamados',
      '/relatorios',
      '/conciliacao',
      '/fechamento',
      '/antes-depois',
    ]) {
      expect(rotaComFiltroGlobal(r)).toBe(true);
    }
    for (const r of ['/veiculos/ABC1D23', '/usuarios', '/gastos', '/gastos/a/b', '/campo']) {
      expect(rotaComFiltroGlobal(r)).toBe(false);
    }
  });

  it('documento x navegação do app', () => {
    const h = (o: Record<string, string>) => new Headers(o);
    expect(ehNavegacaoDeDocumento(h({ 'sec-fetch-dest': 'document' }))).toBe(true);
    expect(ehNavegacaoDeDocumento(h({}))).toBe(true);
    expect(ehNavegacaoDeDocumento(h({ 'sec-fetch-dest': 'empty' }))).toBe(false);
    expect(ehNavegacaoDeDocumento(h({ rsc: '1', 'sec-fetch-dest': 'document' }))).toBe(false);
    expect(ehNavegacaoDeDocumento(h({ 'next-router-prefetch': '1' }))).toBe(false);
  });

  it('restaura do cookie só ao abrir a tela sem nenhuma chave do filtro', () => {
    const base = { caminho: '/painel', query: 'aba=gasto', cookie, documento: true };
    expect(destinoComFiltroRestaurado(base)).toBe(
      `/painel?aba=gasto&empresa=${E1}&departamento=${D1}`,
    );
    // a URL manda: qualquer chave do filtro (mesmo de outra combinação) segue como está
    expect(destinoComFiltroRestaurado({ ...base, query: `departamento=${D1}` })).toBeNull();
    // navegação do app (RSC), tela sem filtro, cookie vazio ou inválido: nada
    expect(destinoComFiltroRestaurado({ ...base, documento: false })).toBeNull();
    expect(destinoComFiltroRestaurado({ ...base, caminho: '/usuarios' })).toBeNull();
    expect(destinoComFiltroRestaurado({ ...base, cookie: '' })).toBeNull();
    expect(destinoComFiltroRestaurado({ ...base, cookie: 'empresa=lixo' })).toBeNull();
    expect(destinoComFiltroRestaurado({ ...base, cookie: null })).toBeNull();
  });

  it('o cookie acompanha a URL só nas telas que filtram', () => {
    expect(filtroParaSincronizar('/veiculos', `departamento=${D1}&pagina=2`)).toEqual({
      empresas: [],
      departamento: D1,
    });
    expect(filtroParaSincronizar('/chamados', '')).toEqual({ empresas: [] });
    expect(filtroParaSincronizar('/usuarios', `empresa=${E1}`)).toBeNull();
  });
});
