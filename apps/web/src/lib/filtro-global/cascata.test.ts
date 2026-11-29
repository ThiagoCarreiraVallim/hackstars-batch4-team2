import { describe, expect, it } from 'vitest';
import {
  OPCOES_VAZIAS,
  ajustarCascata,
  alternarEmpresa,
  camposFiltrados,
  codigoDaUnidadePrime,
  dentroDoFiltroGlobal,
  filtroDaSessao,
  resumoFiltroGlobal,
  rotuloUnidade,
  unidadeEscolhida,
  unidadeTravada,
  unidadesDasEmpresas,
} from './cascata';
import {
  AMAZ,
  ARAG,
  COMERCIAL,
  GESTOR,
  OPCOES,
  OPERACAO,
  PALMAS,
  SINOP,
  SORRISO,
} from './__fixtures__/opcoes';

describe('cascata empresa → unidade', () => {
  it('rótulo da unidade com código e cidade', () => {
    expect(codigoDaUnidadePrime('AMAZ03 - Sorriso')).toBe('AMAZ03');
    expect(codigoDaUnidadePrime(null)).toBeNull();
    expect(codigoDaUnidadePrime('  ')).toBeNull();
    expect(rotuloUnidade(OPCOES.unidades[0]!)).toBe('Sorriso (AMAZ03)');
    expect(rotuloUnidade(OPCOES.unidades[2]!)).toBe('Filial Palmas');
  });

  it('unidades filtradas pelas empresas escolhidas', () => {
    expect(unidadesDasEmpresas(OPCOES.unidades, []).map((u) => u.id)).toEqual([
      SORRISO,
      SINOP,
      PALMAS,
    ]);
    expect(unidadesDasEmpresas(OPCOES.unidades, [AMAZ]).map((u) => u.id)).toEqual([SORRISO, SINOP]);
    expect(unidadesDasEmpresas(OPCOES.unidades, [ARAG]).map((u) => u.id)).toEqual([PALMAS]);
  });

  it('trocar a empresa tira a unidade que ficou de fora', () => {
    const f = { empresas: [AMAZ], filialId: SORRISO };
    expect(alternarEmpresa(f, ARAG, OPCOES.unidades)).toEqual({
      empresas: [AMAZ, ARAG],
      filialId: SORRISO,
    });
    expect(alternarEmpresa(f, AMAZ, OPCOES.unidades)).toEqual({ empresas: [], filialId: SORRISO });
    expect(alternarEmpresa({ empresas: [ARAG], filialId: PALMAS }, AMAZ, OPCOES.unidades)).toEqual({
      empresas: [ARAG, AMAZ],
      filialId: PALMAS,
    });
    expect(alternarEmpresa({ empresas: [ARAG], filialId: PALMAS }, ARAG, OPCOES.unidades)).toEqual({
      empresas: [],
      filialId: PALMAS,
    });
    expect(
      alternarEmpresa(
        { empresas: [], filialId: PALMAS, departamento: OPERACAO },
        AMAZ,
        OPCOES.unidades,
      ),
    ).toEqual({ empresas: [AMAZ], departamento: OPERACAO });
    expect(alternarEmpresa(f, null, OPCOES.unidades)).toEqual({ empresas: [], filialId: SORRISO });
    // unidade desconhecida (opções não carregaram): fica
    expect(ajustarCascata({ empresas: [AMAZ], filialId: 'x' }, [])).toEqual({
      empresas: [AMAZ],
      filialId: 'x',
    });
  });
});

describe('gestor de filial travado', () => {
  it('sem empresa nem unidade; setor só entre os dele', () => {
    expect(
      filtroDaSessao({ empresas: [ARAG], filialId: PALMAS, departamento: OPERACAO }, GESTOR),
    ).toEqual({ empresas: [], departamento: OPERACAO });
    expect(filtroDaSessao({ empresas: [], departamento: COMERCIAL }, GESTOR)).toEqual({
      empresas: [],
    });
    expect(unidadeTravada(GESTOR)?.id).toBe(SORRISO);
    expect(unidadeTravada({ ...GESTOR, unidades: OPCOES.unidades })).toBeNull();
    expect(unidadeTravada(OPCOES)).toBeNull();
    expect(unidadeEscolhida({ empresas: [] }, GESTOR)?.cidade).toBe('Sorriso');
  });

  it('resumo mostra a unidade dele e o setor', () => {
    expect(resumoFiltroGlobal({ empresas: [] }, GESTOR)).toBe('Sorriso');
    expect(resumoFiltroGlobal({ empresas: [], departamento: OPERACAO }, GESTOR)).toBe(
      'Sorriso · Operação',
    );
    expect(resumoFiltroGlobal({ empresas: [] }, { ...GESTOR, unidades: [] })).toBe('Sua unidade');
  });
});

describe('resumo e recorte', () => {
  it('"Amazônia · Sorriso · Operação" ou "Toda a frota"', () => {
    expect(resumoFiltroGlobal({ empresas: [] }, OPCOES)).toBe('Toda a frota');
    expect(
      resumoFiltroGlobal({ empresas: [AMAZ], filialId: SORRISO, departamento: OPERACAO }, OPCOES),
    ).toBe('Amazônia · Sorriso · Operação');
    expect(resumoFiltroGlobal({ empresas: [AMAZ, ARAG] }, OPCOES)).toBe('Amazônia, Araguaia');
    expect(resumoFiltroGlobal({ empresas: [AMAZ, ARAG, 'x'] }, OPCOES)).toBe('3 empresas');
    expect(
      resumoFiltroGlobal({ empresas: ['x'], filialId: 'y', departamento: 'z' }, OPCOES_VAZIAS),
    ).toBe('Empresa · Unidade · Setor');
    expect(camposFiltrados({ empresas: [AMAZ], departamento: OPERACAO })).toBe(2);
    expect(unidadeEscolhida({ empresas: [], filialId: SINOP }, OPCOES)?.cidade).toBe('Sinop');
    expect(unidadeEscolhida({ empresas: [] }, OPCOES)).toBeNull();
  });

  it('item dentro do filtro: empresa pela unidade quando o item não traz', () => {
    const f = { empresas: [AMAZ] };
    expect(dentroDoFiltroGlobal({ filialId: SORRISO }, f, OPCOES.unidades)).toBe(true);
    expect(dentroDoFiltroGlobal({ filialId: PALMAS }, f, OPCOES.unidades)).toBe(false);
    expect(dentroDoFiltroGlobal({ filialId: null }, f, OPCOES.unidades)).toBe(false);
    expect(dentroDoFiltroGlobal({ empresaId: AMAZ }, f)).toBe(true);
    const setor = { empresas: [], filialId: SORRISO, departamento: OPERACAO };
    expect(dentroDoFiltroGlobal({ filialId: SORRISO, departamentoId: OPERACAO }, setor)).toBe(true);
    expect(dentroDoFiltroGlobal({ filialId: SORRISO, departamentoId: null }, setor)).toBe(false);
    expect(dentroDoFiltroGlobal({ filialId: SINOP, departamentoId: OPERACAO }, setor)).toBe(false);
    // campo ausente não restringe
    expect(dentroDoFiltroGlobal({}, setor)).toBe(true);
  });
});
