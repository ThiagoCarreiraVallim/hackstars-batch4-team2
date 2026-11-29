import { describe, expect, it } from 'vitest';
import { RESPOSTA_ECONOMIA } from './__fixtures__/economia';
import { economiaSchema } from './api';
import {
  coberturaBaixa,
  formatarLitros,
  formatarPorcento,
  formatarPrecoLitro,
  fracaoCobertura,
  hrefPeriodo,
  lerFiltros,
  rotuloMes,
  rotuloPeriodo,
  rotuloProduto,
  serieMensal,
  somarMeses,
} from './apresentacao';

const AGORA = new Date('2031-06-15T12:00:00Z');
const UUID = '00000000-0000-4000-8000-000000000001';
const dados = (mais: Partial<typeof RESPOSTA_ECONOMIA> = {}) =>
  economiaSchema.parse({ ...RESPOSTA_ECONOMIA, ...mais });

describe('período e filtros da URL', () => {
  it.each([
    ['2031-06', -5, '2031-01'],
    ['2031-01', -1, '2030-12'],
    ['2030-12', 1, '2031-01'],
  ])('somarMeses(%s, %i) = %s', (mes, n, esperado) => {
    expect(somarMeses(mes, n)).toBe(esperado);
  });

  it('padrão: últimos 6 meses até o mês atual em Cuiabá', () => {
    expect(lerFiltros({}, AGORA)).toEqual({
      periodo: '6m',
      filtros: {
        de: '2031-01',
        ate: '2031-06',
        empresas: [],
        filialId: undefined,
        departamentoId: undefined,
      },
    });
    expect(lerFiltros({ periodo: 'mes' }, AGORA).filtros).toMatchObject({
      de: '2031-06',
      ate: '2031-06',
    });
    expect(lerFiltros({ periodo: '12m' }, AGORA).filtros.de).toBe('2030-07');
  });

  it('de/ate explícitos e filtros válidos; inválidos são ignorados', () => {
    const r = lerFiltros(
      {
        de: '2031-02',
        ate: '2031-03',
        empresa: `${UUID},xpto`,
        filial_id: UUID,
        departamento: 'x',
      },
      AGORA,
    );
    expect(r).toEqual({
      periodo: null,
      filtros: {
        de: '2031-02',
        ate: '2031-03',
        empresas: [UUID],
        filialId: UUID,
        departamentoId: undefined,
      },
    });
    expect(lerFiltros({ de: '2031-04', ate: '2031-03' }, AGORA).periodo).toBe('6m');
  });

  it('link do chip mantém os filtros', () => {
    expect(hrefPeriodo({ empresa: UUID, de: '2031-01' }, '3m')).toBe(
      `/painel/economia?empresa=${UUID}&periodo=3m`,
    );
  });

  it('rótulos de mês e período', () => {
    expect(rotuloMes('2031-05')).toBe('mai/2031');
    expect(rotuloPeriodo({ de: '2031-05', ate: '2031-05' })).toBe('mai/2031');
    expect(rotuloPeriodo({ de: '2031-01', ate: '2031-06' })).toBe('jan/2031 a jun/2031');
  });
});

describe('série, cobertura e formatos', () => {
  it('uma barra por mês e o mês atual hachurado', () => {
    expect(serieMensal(dados(), AGORA)).toEqual({
      linhas: [
        { rotulo: 'mai/2031', conservadora: 200, maxima: 480 },
        { rotulo: 'jun/2031', conservadora: 210.2, maxima: 500.75 },
      ],
      mesParcial: 'jun/2031',
    });
  });

  it('com várias empresas, uma barra por mês e empresa', () => {
    const d = dados({
      por_mes: [
        ...RESPOSTA_ECONOMIA.por_mes,
        { ...RESPOSTA_ECONOMIA.por_mes[0]!, empresa: 'Outra Empresa' },
      ],
    });
    const s = serieMensal(d, AGORA);
    expect(s.linhas.map((l) => l.rotulo)).toContain('mai/2031 · Outra Empresa');
    expect(s.mesParcial).toBeUndefined();
  });

  it('cobertura: fração, baixa abaixo de 50 % e sem abastecimentos', () => {
    expect(fracaoCobertura(dados())).toBe(0.75);
    expect(coberturaBaixa(dados())).toBe(false);
    const baixa = dados({ cobertura: { abastecimentos_com_referencia: 4, total: 10 } });
    expect(coberturaBaixa(baixa)).toBe(true);
    const vazio = dados({ cobertura: { abastecimentos_com_referencia: 0, total: 0 } });
    expect(fracaoCobertura(vazio)).toBeNull();
    expect(coberturaBaixa(vazio)).toBe(false);
  });

  it('formatos sem NaN', () => {
    expect(formatarPrecoLitro(6.399)).toBe('R$ 6,399/L');
    expect(formatarPrecoLitro(null)).toBe('—');
    expect(formatarPorcento(7.8)).toBe('7,8 %');
    expect(formatarPorcento(null)).toBe('—');
    expect(formatarLitros(1234.5)).toBe('1.235 L');
    expect(rotuloProduto('diesel_s10')).toBe('Diesel S10');
  });
});
