import { describe, expect, it } from 'vitest';
import {
  CODIGOS_UNIDADE_INEXISTENTE,
  chave,
  codigoUnidade,
  normalizarCidade,
  normalizarContrato,
  normalizarDepartamento,
  normalizarEmpresa,
  parseDataPlanilha,
  parseValorPlanilha,
  texto,
} from './normalizar';

describe('normalização de textos da planilha', () => {
  it('chave tira acento, caixa e espaços extras', () => {
    expect(chave('  Serviços   CORPORATIVO ')).toBe('servicos corporativo');
    expect(chave(null)).toBe('');
    expect(chave(12)).toBe('12');
    expect(texto(new Date(Date.UTC(2026, 0, 2)))).toBe('2026-01-02');
    expect(texto(undefined)).toBe('');
  });

  it('cidades, com LRV = Lucas do Rio Verde', () => {
    expect(normalizarCidade('LRV')).toBe('Lucas do Rio Verde');
    expect(normalizarCidade('matupa')).toBe('Matupá');
    expect(normalizarCidade('Cuiabá')).toBeNull();
  });

  it('departamentos (null = sem departamento fixo, undefined = desconhecido)', () => {
    expect(normalizarDepartamento('SERVIÇOS')).toBe('servicos');
    expect(normalizarDepartamento('serviços')).toBe('servicos');
    expect(normalizarDepartamento('Corporativo ADM')).toBe('corporativo');
    expect(normalizarDepartamento('SERVIÇOS CORPORATIVO')).toBe('corporativo');
    expect(normalizarDepartamento('consorcio')).toBe('consorcio');
    expect(normalizarDepartamento('Diretoria')).toBe('administrativo');
    expect(normalizarDepartamento('SEM DEPARTAMENTO FIXO')).toBeNull();
    expect(normalizarDepartamento('')).toBeNull();
    expect(normalizarDepartamento('Cozinha')).toBeUndefined();
    expect(normalizarDepartamento('DIRETORIA')).toBe('administrativo');
  });

  it('código da unidade: primeiro bloco antes de espaço ou hífen, maiúsculo', () => {
    expect(codigoUnidade('X01 - SERVICOS')).toBe('X01');
    expect(codigoUnidade('x01  servicos')).toBe('X01');
    expect(codigoUnidade('X01-SERV')).toBe('X01');
    expect(codigoUnidade('  amaz08 ')).toBe('AMAZ08');
    expect(codigoUnidade('')).toBe('');
    expect(codigoUnidade(' - X02 oficina')).toBe('X02');
    expect(CODIGOS_UNIDADE_INEXISTENTE.has('AMAZ07')).toBe(true);
    expect(CODIGOS_UNIDADE_INEXISTENTE.has('AMAZ11')).toBe(true);
    expect(CODIGOS_UNIDADE_INEXISTENTE.has('AMAZ06')).toBe(false);
    expect(CODIGOS_UNIDADE_INEXISTENTE.has('AMAZ12')).toBe(false);
  });

  it('tipo de frota com as grafias da planilha', () => {
    expect(normalizarContrato('Locação das Americas')).toBe('locacao_americas');
    expect(normalizarContrato('Trans America')).toBe('transamerica');
    expect(normalizarContrato('Alugada (TransAmerica)')).toBe('transamerica');
    expect(normalizarContrato('LOCALIZA')).toBe('localiza');
    expect(normalizarContrato('Propria')).toBe('proprio');
    expect(normalizarContrato('Propia')).toBe('proprio');
    expect(normalizarContrato('Próprio')).toBe('proprio');
    expect(normalizarContrato('')).toBeNull();
  });

  it('empresa pelo nome da aba', () => {
    expect(normalizarEmpresa('Amazônia')).toBe('amazonia');
    expect(normalizarEmpresa('ARAGUAIA')).toBe('araguaia');
    expect(normalizarEmpresa('Tratormáq')).toBe('tratormaq');
    expect(normalizarEmpresa('Planilha1')).toBeNull();
  });
});

describe('parseDataPlanilha', () => {
  const dia = (a: number, m: number, d: number) => new Date(Date.UTC(a, m - 1, d));
  it('Date, serial do Excel, dd/mm/aaaa e ISO', () => {
    expect(parseDataPlanilha(new Date('2027-03-15T10:00:00Z'))).toEqual(dia(2027, 3, 15));
    expect(parseDataPlanilha(46_082)).toEqual(dia(2026, 3, 1));
    expect(parseDataPlanilha('05/10/2026')).toEqual(dia(2026, 10, 5));
    expect(parseDataPlanilha('2026-10-05')).toEqual(dia(2026, 10, 5));
  });
  it('0 e vazio = sem data; inválido = undefined', () => {
    expect(parseDataPlanilha(0)).toBeNull();
    expect(parseDataPlanilha('0')).toBeNull();
    expect(parseDataPlanilha(null)).toBeNull();
    expect(parseDataPlanilha(' ')).toBeNull();
    expect(parseDataPlanilha('31/02/2026')).toBeUndefined();
    expect(parseDataPlanilha('amanhã')).toBeUndefined();
    expect(parseDataPlanilha(-3)).toBeUndefined();
    expect(parseDataPlanilha(new Date('x'))).toBeUndefined();
  });
});

describe('parseValorPlanilha', () => {
  it('número, pt-BR com R$ e en', () => {
    expect(parseValorPlanilha(1234.5)).toBe(1234.5);
    expect(parseValorPlanilha('R$ 1.234,56')).toBe(1234.56);
    expect(parseValorPlanilha('1234.56')).toBe(1234.56);
    expect(parseValorPlanilha('-')).toBeNull();
    expect(parseValorPlanilha(null)).toBeNull();
    expect(parseValorPlanilha('abc')).toBeUndefined();
    expect(parseValorPlanilha(true)).toBeUndefined();
    expect(parseValorPlanilha(Number.NaN)).toBeUndefined();
  });
});
