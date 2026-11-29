import { DEPARTAMENTOS } from '@frota/domain';
import { describe, expect, it } from 'vitest';
import { AREA_DEPARTAMENTO, CATEGORIA_ORCAMENTO, categoriasOrcamento } from './mapas';

describe('mapas do C3', () => {
  it('área do orçamento → departamento existente (ou null)', () => {
    expect(AREA_DEPARTAMENTO.maquinas).toBe('comercial');
    expect(AREA_DEPARTAMENTO.negocios_digitais).toBeNull();
    for (const d of Object.values(AREA_DEPARTAMENTO)) {
      if (d) expect(DEPARTAMENTOS).toContain(d);
    }
  });

  it('categorias do orçamento → categoria e frota', () => {
    expect(categoriasOrcamento('locacao').sort()).toEqual([
      'locacao_automovel',
      'locacao_caminhao',
      'rastreador',
    ]);
    expect(categoriasOrcamento('manutencao').sort()).toEqual([
      'locacao_manutencao_multa',
      'manutencao_frota',
    ]);
    expect(categoriasOrcamento('combustivel')).toEqual([]);
    expect(CATEGORIA_ORCAMENTO.manutencao_frota!.frota).toBe('propria');
  });
});
