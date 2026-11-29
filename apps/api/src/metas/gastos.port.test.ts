import { describe, expect, it } from 'vitest';
import { FILIAL_ALFA, LINHAS_C3 } from '../__fixtures__/gastos-c3';
import { DIMENSOES_GASTOS, agruparLinhas } from './gastos.port';

describe('agruparLinhas (formato C3)', () => {
  it('soma valor e litros pelas dimensões pedidas', () => {
    const porCategoria = agruparLinhas(LINHAS_C3, ['mes', 'categoria']);
    expect(porCategoria.find((l) => l.mes === '2026-11' && l.categoria === 'combustivel')).toEqual({
      mes: '2026-11',
      categoria: 'combustivel',
      valor: 9800,
      litros: 1740,
    });
    expect(
      porCategoria.find((l) => l.mes === '2026-11' && l.categoria === 'manutencao'),
    ).toMatchObject({ valor: 4000, litros: null });
  });

  it('sem dimensão: um total; filial', () => {
    expect(agruparLinhas(LINHAS_C3, [])).toEqual([{ valor: 22800, litros: 3040 }]);
    expect(agruparLinhas(LINHAS_C3, ['filial']).find((l) => l.filial === FILIAL_ALFA)).toEqual({
      filial: FILIAL_ALFA,
      valor: 17100,
      litros: 2190,
    });
    expect(DIMENSOES_GASTOS).toContain('frota');
  });
});
