import { describe, expect, it } from 'vitest';
import {
  COOKIE_FILTRO_GLOBAL,
  comFiltroGlobal,
  cookieFiltroGlobal,
  filtroDoCookie,
  filtroGlobalVazio,
  lerFiltroGlobal,
  mesmoFiltroGlobal,
  paresFiltroGlobal,
  temChaveGlobal,
  trocarFiltroGlobal,
  valorCookieFiltroGlobal,
} from './estado';

const E1 = 'e1000000-0000-4000-8000-000000000001';
const E2 = 'e2000000-0000-4000-8000-000000000002';
const F1 = 'f1000000-0000-4000-8000-000000000001';
const D1 = 'd1000000-0000-4000-8000-000000000001';

describe('estado do filtro global', () => {
  it('lê da URL (objeto ou URLSearchParams), valida UUID e tira repetidos', () => {
    expect(
      lerFiltroGlobal({ empresa: `${E1}, x ,${E1}`, filial_id: F1, departamento: 'nao-uuid' }),
    ).toEqual({ empresas: [E1], filialId: F1 });
    expect(
      lerFiltroGlobal(new URLSearchParams(`empresa=${E1}&empresa=${E2}&departamento=${D1}`)),
    ).toEqual({ empresas: [E1, E2], departamento: D1 });
    expect(lerFiltroGlobal({ empresa: [E2, E1], filial_id: [F1, 'outro'] })).toEqual({
      empresas: [E2, E1],
      filialId: F1,
    });
    expect(lerFiltroGlobal({})).toEqual({ empresas: [] });
  });

  it('chave na URL, filtro vazio e igualdade', () => {
    expect(temChaveGlobal({ departamento: '' })).toBe(true);
    expect(temChaveGlobal(new URLSearchParams('periodo=3m'))).toBe(false);
    expect(filtroGlobalVazio({ empresas: [] })).toBe(true);
    expect(filtroGlobalVazio({ empresas: [], departamento: D1 })).toBe(false);
    expect(mesmoFiltroGlobal({ empresas: [E1] }, { empresas: [E1] })).toBe(true);
    expect(mesmoFiltroGlobal({ empresas: [E1] }, { empresas: [E1], filialId: F1 })).toBe(false);
  });

  it('troca só as chaves globais; zera a paginação quando o filtro muda', () => {
    const f = { empresas: [E1, E2], filialId: F1 };
    expect(paresFiltroGlobal(f)).toEqual([
      ['empresa', `${E1},${E2}`],
      ['filial_id', F1],
    ]);
    expect(trocarFiltroGlobal(`periodo=3m&departamento=${D1}&pagina=3`, f)).toBe(
      `periodo=3m&empresa=${encodeURIComponent(`${E1},${E2}`)}&filial_id=${F1}`,
    );
    // mesmo filtro: a página fica
    expect(trocarFiltroGlobal(`filial_id=${F1}&mais=2`, { empresas: [], filialId: F1 })).toBe(
      `mais=2&filial_id=${F1}`,
    );
    expect(trocarFiltroGlobal(`empresa=${E1}`, { empresas: [] })).toBe('');
  });

  it('href do menu leva o filtro e mantém o resto e o #hash', () => {
    const f = { empresas: [], departamento: D1 };
    expect(comFiltroGlobal('/painel', f)).toBe(`/painel?departamento=${D1}`);
    expect(comFiltroGlobal(`/gastos/total?aba=x&filial_id=${F1}#tabela`, f)).toBe(
      `/gastos/total?aba=x&departamento=${D1}#tabela`,
    );
    expect(comFiltroGlobal('/usuarios', { empresas: [] })).toBe('/usuarios');
  });

  it('URL ↔ cookie: grava a query, lê de volta (com ou sem %), lixo vira vazio', () => {
    const f = { empresas: [E1, E2], filialId: F1, departamento: D1 };
    const valor = valorCookieFiltroGlobal(f);
    expect(filtroDoCookie(valor)).toEqual(f);
    expect(filtroDoCookie(encodeURIComponent(valor))).toEqual(f);
    expect(filtroDoCookie(undefined)).toEqual({ empresas: [] });
    expect(filtroDoCookie('%E0%A4%A')).toEqual({ empresas: [] });
    expect(filtroDoCookie('empresa=<script>')).toEqual({ empresas: [] });

    const cookie = cookieFiltroGlobal(f);
    expect(cookie.startsWith(`${COOKIE_FILTRO_GLOBAL}=${encodeURIComponent(valor)};`)).toBe(true);
    expect(cookie).toContain('path=/');
    expect(cookie).toContain('samesite=lax');
    expect(cookie).toMatch(/max-age=2592000/);
    // limpar apaga o cookie
    expect(cookieFiltroGlobal({ empresas: [] })).toBe(
      `${COOKIE_FILTRO_GLOBAL}=; path=/; max-age=0; samesite=lax`,
    );
  });
});
