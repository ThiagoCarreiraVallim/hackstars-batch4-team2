import { describe, expect, it } from 'vitest';
import { AGORA, DEP_S, EMP_A, EMP_B, FIL_1, dadosFixture } from './__fixtures__/dados';
import {
  buscaDosFiltros,
  consulta,
  dimensaoLocal,
  escopoPainel,
  filtrosAtivos,
  hrefCom,
  lerFiltros,
  resumoFiltros,
  rotuloFilial,
  vePorEmpresa,
} from './filtros';
import { periodoDe } from './periodo';

const rede = { travado: false };
const opcoes = dadosFixture().opcoes;

describe('filtros do painel', () => {
  it('perfil: gestor de filial travado; rede vê por empresa', () => {
    expect(escopoPainel({ papeis: ['gestor_filial'] }).travado).toBe(true);
    expect(escopoPainel({ papeis: ['gestor_filial', 'gestao_frota'] }).travado).toBe(false);
    expect(escopoPainel(null).travado).toBe(false);
    expect(vePorEmpresa({ papeis: ['diretoria'] })).toBe(true);
    expect(vePorEmpresa({ papeis: ['gestor_filial'] })).toBe(false);
    expect(vePorEmpresa(null)).toBe(false);
  });

  it('lê e valida os searchParams', () => {
    const f = lerFiltros(
      {
        empresa: `${EMP_A},x,${EMP_A}`,
        filial_id: FIL_1,
        departamento: 'nao-uuid',
        cidade: ' Cuiabá ',
      },
      rede,
    );
    expect(f).toEqual({
      empresa: [EMP_A],
      filialId: FIL_1,
      departamento: undefined,
      cidade: 'Cuiabá',
    });
    // travado: ignora empresa e unidade da URL (a API aplica a filial da sessão, C4); o setor
    // vale e a API confere se é um dos setores do gestor
    expect(
      lerFiltros({ empresa: EMP_A, filial_id: FIL_1, departamento: DEP_S }, { travado: true }),
    ).toEqual({ empresa: [], departamento: DEP_S });
    expect(lerFiltros({ empresa: EMP_A, filial_id: FIL_1 }, { travado: true })).toEqual({
      empresa: [],
    });
    expect(consulta({ empresa: [] }, { de: '2026-01', ate: '2026-02' })).toEqual({
      de: '2026-01',
      ate: '2026-02',
      empresa: undefined,
      cidade: undefined,
      filialId: undefined,
      departamento: undefined,
    });
  });

  it('dimensão de local como locDim', () => {
    expect(dimensaoLocal({ travado: true }, { empresa: [] })).toBe('filial');
    expect(dimensaoLocal(rede, { empresa: [], filialId: FIL_1 })).toBe('filial');
    expect(dimensaoLocal(rede, { empresa: [] })).toBe('empresa');
    expect(dimensaoLocal(rede, { empresa: [EMP_A] })).toBe('filial');
  });

  it('resumo "Mostrando" e contagem de filtros', () => {
    const p = periodoDe({}, AGORA);
    expect(resumoFiltros({ empresa: [] }, p, opcoes, rede)).toBe('Grupo · 12 meses completos');
    expect(resumoFiltros({ empresa: [EMP_A, EMP_B], departamento: DEP_S }, p, opcoes, rede)).toBe(
      'Empresa A, Empresa B · Serviços · 12 meses completos',
    );
    expect(resumoFiltros({ empresa: [], filialId: FIL_1, cidade: 'X' }, p, opcoes, rede)).toBe(
      'AMAZ01 · X · 12 meses completos',
    );
    expect(resumoFiltros({ empresa: [] }, p, null, { travado: true })).toMatch(/^Sua unidade/);
    const ano = periodoDe({ de: '2026-01', ate: '2026-11' }, AGORA);
    expect(resumoFiltros({ empresa: [] }, ano, opcoes, rede)).toBe('Grupo · Ano 2026');
    expect(filtrosAtivos({ empresa: [EMP_A], departamento: DEP_S }, ano)).toBe(1);
    expect(filtrosAtivos({ empresa: [], cidade: 'Cuiabá' }, ano)).toBe(2);
    expect(filtrosAtivos({ empresa: [] }, p)).toBe(0);
    expect(rotuloFilial({ nome: 'Filial', unidadePrime: null })).toBe('Filial');
  });

  it('hrefs com searchParams', () => {
    expect(
      hrefCom('/painel', { aba: 'gasto', de: '2026-01' }, { aba: undefined, v_total: 'x' }),
    ).toBe('/painel?de=2026-01&v_total=x');
    expect(hrefCom('/painel', {}, {})).toBe('/painel');
    expect(buscaDosFiltros({ aba: 'gasto', de: '2026-01', v_total: 'x', empresa: EMP_A })).toEqual({
      de: '2026-01',
      empresa: EMP_A,
    });
  });
});
