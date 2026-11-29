import { describe, expect, it } from 'vitest';
import {
  chipsDePeriodo,
  filtrosDaBusca,
  hrefPeriodo,
  intervaloDoPeriodo,
  lerPeriodo,
  mesAntes,
} from './filtros';

const E1 = '7a000000-0000-4000-8000-0000000000e1';
const E2 = '7a000000-0000-4000-8000-0000000000e2';
const F = '7a000000-0000-4000-8000-000000000001';
const S = '7a000000-0000-4000-8000-0000000000d1';
// 20/11/2026 meio-dia em Cuiabá
const AGORA = new Date('2026-11-20T16:00:00Z');

describe('período da tela', () => {
  it('lê o período da URL; desconhecido = como foi salvo', () => {
    expect(lerPeriodo({ periodo: '3m' })).toBe('3m');
    expect(lerPeriodo({ periodo: ['6m', 'mes'] })).toBe('6m');
    expect(lerPeriodo({ periodo: 'ontem' })).toBe('salvo');
    expect(lerPeriodo({})).toBe('salvo');
  });

  it('meses para trás atravessam o ano', () => {
    expect(mesAntes('2026-11', 2)).toBe('2026-09');
    expect(mesAntes('2026-02', 3)).toBe('2025-11');
    expect(mesAntes('2026-01', 12)).toBe('2025-01');
  });

  it('intervalo em Cuiabá', () => {
    expect(intervaloDoPeriodo('salvo', AGORA)).toBeNull();
    expect(intervaloDoPeriodo('mes', AGORA)).toEqual({ de: '2026-11', ate: '2026-11' });
    expect(intervaloDoPeriodo('12m', AGORA)).toEqual({ de: '2025-12', ate: '2026-11' });
    // 1º de dezembro 02h UTC ainda é 30/11 em Cuiabá
    expect(intervaloDoPeriodo('mes', new Date('2026-12-01T02:00:00Z'))).toEqual({
      de: '2026-11',
      ate: '2026-11',
    });
  });
});

describe('filtrosDaBusca', () => {
  it('filtro global + período nas chaves da API', () => {
    expect(
      filtrosDaBusca({ empresa: E1, filial_id: F, departamento: S, periodo: '3m' }, AGORA),
    ).toEqual({
      empresa_id: E1,
      filial_id: F,
      departamento_id: S,
      de: '2026-09',
      ate: '2026-11',
    });
  });

  it('várias empresas: cada widget fica com a sua; nada na URL = nada', () => {
    expect(filtrosDaBusca({ empresa: `${E1},${E2}` }, AGORA)).toEqual({});
    expect(filtrosDaBusca({ filial_id: 'sinop' }, AGORA)).toEqual({});
  });
});

describe('chips de período', () => {
  it('mantém o filtro global e marca o atual', () => {
    const busca = { empresa: [E1], filial_id: F, periodo: '6m' };
    expect(hrefPeriodo('/dashboards/x', busca, 'mes')).toBe(
      `/dashboards/x?empresa=${E1}&filial_id=${F}&periodo=mes`,
    );
    expect(hrefPeriodo('/dashboards/x', { periodo: '6m' }, 'salvo')).toBe('/dashboards/x');
    const chips = chipsDePeriodo('/dashboards/x', busca);
    expect(chips.map((c) => [c.valor, c.atual])).toEqual([
      ['salvo', false],
      ['mes', false],
      ['3m', false],
      ['6m', true],
      ['12m', false],
    ]);
    expect(chips[0]!.rotulo).toBe('Como foi salvo');
  });
});
