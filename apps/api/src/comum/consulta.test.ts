import { describe, expect, it } from 'vitest';
import {
  booleanoConsulta,
  dataIso,
  fimDiaMt,
  inicioDiaMt,
  diaSchema,
  mesAtual,
  mesSchema,
  mesSeguinte,
  textoOpcional,
} from './consulta';

describe('consulta', () => {
  it('booleano da query string', () => {
    expect(booleanoConsulta.parse('false')).toBe(false);
    expect(booleanoConsulta.parse('1')).toBe(true);
    expect(booleanoConsulta.safeParse('talvez').success).toBe(false);
  });

  it('dia e mês viram Date 00:00 UTC', () => {
    expect(diaSchema.parse('2026-11-28')).toEqual(new Date('2026-11-28T00:00:00Z'));
    expect(diaSchema.safeParse('28/11/2026').success).toBe(false);
    expect(mesSchema.parse('2026-02')).toEqual(new Date('2026-02-01T00:00:00Z'));
    expect(mesSchema.safeParse('2026-13').success).toBe(false);
  });

  it('dataIso, mês seguinte e mês atual em MT', () => {
    expect(dataIso(new Date('2026-11-28T00:00:00Z'))).toBe('2026-11-28');
    expect(dataIso(null)).toBeNull();
    expect(mesSeguinte(new Date('2026-12-01T00:00:00Z'))).toEqual(new Date('2027-01-01T00:00:00Z'));
    // 1º/12 às 02:00 UTC ainda é 30/11 em MT
    expect(mesAtual(new Date('2026-12-01T02:00:00Z'))).toEqual(new Date('2026-11-01T00:00:00Z'));
  });

  it('limites do dia em MT', () => {
    const dia = new Date('2026-11-28T00:00:00Z');
    expect(inicioDiaMt(dia)).toEqual(new Date('2026-11-28T04:00:00Z'));
    expect(fimDiaMt(dia)).toEqual(new Date('2026-11-29T04:00:00Z'));
  });

  it('texto opcional aceita null e rejeita vazio', () => {
    expect(textoOpcional().parse(null)).toBeNull();
    expect(textoOpcional().safeParse('  ').success).toBe(false);
  });
});
