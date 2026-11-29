import { describe, expect, it } from 'vitest';
import { F_ALFA } from './__fixtures__/respostas';
import {
  consultaDaApi,
  hrefCom,
  lerFiltros,
  mesAtualMt,
  periodoDaApi,
  rotuloMes,
  rotuloPeriodo,
  somarMeses,
} from './filtros';

const AGORA = new Date('2026-11-28T15:00:00Z');

describe('filtros das telas de indicadores', () => {
  it('lê os searchParams e ignora valor inválido', () => {
    expect(lerFiltros({})).toEqual({ periodo: 'mes' });
    expect(
      lerFiltros({
        periodo: '6m',
        filial_id: F_ALFA,
        empresa: 'x',
        mes: '2026-13',
        cidade: ' Alfa ',
      }),
    ).toEqual({ periodo: '6m', filial: F_ALFA, cidade: 'Alfa' });
    // empresa, unidade e setor do filtro global; o antigo `filial` da tela não vale mais
    const E2 = 'ea000000-0000-4000-8000-000000000002';
    expect(
      lerFiltros({ empresa: `${F_ALFA},${E2}`, filial: F_ALFA, departamento: F_ALFA }),
    ).toEqual({ periodo: 'mes', empresa: `${F_ALFA},${E2}`, departamento: F_ALFA });
    expect(lerFiltros({ periodo: ['3m', 'ano'], mes: '2026-10' })).toMatchObject({
      periodo: '3m',
      mes: '2026-10',
    });
    expect(lerFiltros({ periodo: 'semana' }).periodo).toBe('mes');
  });

  it('período da API: mês atual em MT, 3/6 meses, ano e detalhe de um mês', () => {
    expect(mesAtualMt(new Date('2026-12-01T02:00:00Z'))).toBe('2026-11');
    expect(periodoDaApi({ periodo: 'mes' }, AGORA)).toEqual({ de: '2026-11', ate: '2026-11' });
    expect(periodoDaApi({ periodo: '3m' }, AGORA)).toEqual({ de: '2026-09', ate: '2026-11' });
    expect(periodoDaApi({ periodo: '6m' }, AGORA).de).toBe('2026-06');
    expect(periodoDaApi({ periodo: 'ano' }, AGORA).de).toBe('2026-01');
    expect(periodoDaApi({ periodo: 'ano', mes: '2026-05' }, AGORA)).toEqual({
      de: '2026-05',
      ate: '2026-05',
    });
    expect(somarMeses('2026-01', -1)).toBe('2025-12');
  });

  it('consulta snake_case, com ou sem departamento', () => {
    const f = { periodo: 'mes' as const, filial: F_ALFA, departamento: 'd' };
    expect(consultaDaApi(f, AGORA)).toMatchObject({ filial_id: F_ALFA, departamento: 'd' });
    expect(consultaDaApi(f, AGORA, { comDepartamento: false }).departamento).toBeUndefined();
  });

  it('href mantém os filtros e aplica as mudanças; rótulos de mês', () => {
    expect(hrefCom('/metas', { periodo: '3m', visao: 'gastos' }, { visao: 'manutencao' })).toBe(
      '/metas?periodo=3m&visao=manutencao',
    );
    expect(hrefCom('/metas', { mes: '2026-11' }, { mes: undefined })).toBe('/metas');
    expect(rotuloMes('2026-11')).toBe('nov/26');
    expect(rotuloPeriodo({ de: '2026-09', ate: '2026-11' })).toBe('set/26 a nov/26');
    expect(rotuloPeriodo({ de: '2026-11', ate: '2026-11' })).toBe('nov/26');
  });
});
