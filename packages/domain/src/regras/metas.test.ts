import { describe, expect, it } from 'vitest';
import {
  excessoEmReais,
  faixaChecklistMeta,
  faixaMeta,
  percentualDaMeta,
  resolverMeta,
  semanasChecklistEmDia,
  type MetaVigente,
} from './metas';

const NOV = new Date('2026-11-01T00:00:00Z');
const OUT = new Date('2026-10-01T00:00:00Z');
const DEZ = new Date('2026-12-01T00:00:00Z');
const F1 = 'f1';
const F2 = 'f2';
const D1 = 'd1';
const D2 = 'd2';

type Meta = MetaVigente & { id: string };
const meta = (id: string, filialId: string | null, departamentoId: string | null, ini = OUT) =>
  ({ id, filialId, departamentoId, competenciaInicio: ini }) as Meta;

describe('percentualDaMeta', () => {
  it('inteiro; null sem meta ou sem realizado', () => {
    expect(percentualDaMeta(850, 900)).toBe(94);
    expect(percentualDaMeta(0, 900)).toBe(0);
    expect(percentualDaMeta(100, 0)).toBeNull();
    expect(percentualDaMeta(100, -5)).toBeNull();
    expect(percentualDaMeta(null, 900)).toBeNull();
    expect(percentualDaMeta(undefined, 900)).toBeNull();
    expect(percentualDaMeta(100, null)).toBeNull();
    expect(percentualDaMeta(Number.NaN, 900)).toBeNull();
  });
});

describe('faixas', () => {
  it('gasto: ≤ 100 ok, ≤ 105 atenção, > 105 crítico', () => {
    expect(faixaMeta(100)).toBe('ok');
    expect(faixaMeta(101)).toBe('atencao');
    expect(faixaMeta(105)).toBe('atencao');
    expect(faixaMeta(106)).toBe('critico');
  });
  it('checklist: ≥ meta ok, ≥ 70 atenção, abaixo crítico', () => {
    expect(faixaChecklistMeta(90)).toBe('ok');
    expect(faixaChecklistMeta(89)).toBe('atencao');
    expect(faixaChecklistMeta(70)).toBe('atencao');
    expect(faixaChecklistMeta(69)).toBe('critico');
    expect(faixaChecklistMeta(80, 80)).toBe('ok');
  });
});

describe('resolverMeta', () => {
  const metas = [
    meta('padrao', null, null),
    meta('filial', F1, null),
    meta('dep-todas', null, D1),
    meta('filial-dep', F1, D1),
  ];
  const alvo = (filialId: string, departamentoId: string | null, competencia = NOV) => ({
    filialId,
    departamentoId,
    competencia,
  });

  it('4 níveis: filial + dep > todas + dep > filial > padrão', () => {
    expect(resolverMeta(metas, alvo(F1, D1))?.id).toBe('filial-dep');
    expect(resolverMeta(metas, alvo(F2, D1))?.id).toBe('dep-todas');
    expect(resolverMeta(metas, alvo(F1, D2))?.id).toBe('filial');
    expect(resolverMeta(metas, alvo(F2, D2))?.id).toBe('padrao');
  });

  it('departamento novo (sem meta própria) herda o padrão do grupo', () => {
    expect(resolverMeta(metas, alvo(F2, 'novo'))?.id).toBe('padrao');
    expect(resolverMeta(metas, alvo(F2, null))?.id).toBe('padrao');
  });

  it('só vale a partir da competência; no mesmo nível, a mais recente vigente', () => {
    const lista = [meta('out', null, null, OUT), meta('dez', null, null, DEZ)];
    expect(resolverMeta(lista, alvo(F1, D1, NOV))?.id).toBe('out');
    expect(resolverMeta(lista, alvo(F1, D1, DEZ))?.id).toBe('dez');
    expect(resolverMeta(lista, alvo(F1, D1, new Date('2026-09-01T00:00:00Z')))).toBeNull();
  });

  it('ignora meta inativa e sem nenhuma devolve null', () => {
    expect(resolverMeta([{ ...meta('x', null, null), ativo: false }], alvo(F1, D1))).toBeNull();
    expect(resolverMeta([], alvo(F1, D1))).toBeNull();
  });
});

describe('excessoEmReais', () => {
  it('gasto × (1 − 100/pct): positivo acima, negativo economia, 0 sem pct', () => {
    expect(excessoEmReais({ gasto: 1100, pct: 110 })).toBe(100);
    expect(excessoEmReais({ gasto: 900, pct: 90 })).toBe(-100);
    expect(excessoEmReais({ gasto: 900, pct: null })).toBe(0);
    expect(excessoEmReais({ gasto: 900, pct: 0 })).toBe(0);
  });
});

describe('semanasChecklistEmDia', () => {
  // novembro/2026: sextas 6, 13, 20, 27
  const inicio = new Date('2026-11-01T04:00:00Z');
  const fim = new Date('2026-12-01T04:00:00Z');
  const agora = new Date('2026-12-05T12:00:00Z');

  it('conta as semanas com prazo no mês; sem entrega na semana = bloqueado', () => {
    const entregas = [
      new Date('2026-11-03T12:00:00Z'),
      new Date('2026-11-10T12:00:00Z'),
      new Date('2026-11-24T12:00:00Z'),
    ];
    expect(semanasChecklistEmDia({ entregas, inicio, fim, agora })).toEqual({
      emDia: 3,
      total: 4,
    });
  });

  it('mês corrente: só as semanas cujo prazo já passou', () => {
    const agoraNov = new Date('2026-11-18T12:00:00Z');
    expect(semanasChecklistEmDia({ entregas: [], inicio, fim, agora: agoraNov })).toEqual({
      emDia: 0,
      total: 2,
    });
  });

  it('entrega atrasada na mesma semana tira do bloqueio no fim da semana', () => {
    const atrasada = [new Date('2026-11-07T12:00:00Z')];
    expect(
      semanasChecklistEmDia({
        entregas: atrasada,
        inicio,
        fim: new Date('2026-11-09T04:00:00Z'),
        agora,
      }),
    ).toEqual({ emDia: 1, total: 1 });
  });

  it('semanas antes do início da política não contam', () => {
    expect(
      semanasChecklistEmDia({
        entregas: [],
        inicio,
        fim,
        agora,
        politicaInicio: new Date('2026-11-21T00:00:00Z'),
      }),
    ).toEqual({ emDia: 0, total: 1 });
  });
});
