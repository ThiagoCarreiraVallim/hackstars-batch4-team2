import { describe, expect, it } from 'vitest';
import {
  filtrosBloqueiosSchema,
  filtrosGastosSchema,
  filtrosPeriodoSchema,
  itensDaLista,
  mesesEntre,
} from './indicadores.schema';

const uuid = '00000000-0000-4000-8000-000000000001';

describe('filtros do C3', () => {
  it('aceita período, listas e agrupar válidos', () => {
    const f = filtrosGastosSchema.parse({
      de: '2026-01',
      ate: '2026-03',
      empresa: `${uuid},${uuid}`,
      agrupar: 'mes,categoria',
    });
    expect(itensDaLista(f.agrupar)).toEqual(['mes', 'categoria']);
    expect(itensDaLista(f.empresa)).toEqual([uuid, uuid]);
    expect(itensDaLista(undefined)).toEqual([]);
  });

  it('agrupar fora da lista, repetido ou ausente = mensagem com os aceitos', () => {
    const r = filtrosGastosSchema.safeParse({ de: '2026-01', ate: '2026-01', agrupar: 'xpto' });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.message).toMatch(/^agrupar aceita: mes, empresa/);
    expect(
      filtrosGastosSchema.safeParse({ de: '2026-01', ate: '2026-01', agrupar: 'mes,mes' }).success,
    ).toBe(false);
    expect(filtrosGastosSchema.safeParse({ de: '2026-01', ate: '2026-01' }).success).toBe(false);
    expect(
      filtrosBloqueiosSchema.safeParse({ de: '2026-01', ate: '2026-01', agrupar: 'regra' }).success,
    ).toBe(true);
    expect(
      filtrosBloqueiosSchema.safeParse({ de: '2026-01', ate: '2026-01', agrupar: 'categoria' })
        .success,
    ).toBe(false);
  });

  it('de <= ate, no máximo 24 meses, uuid válido', () => {
    expect(filtrosPeriodoSchema.safeParse({ de: '2026-03', ate: '2026-01' }).success).toBe(false);
    expect(filtrosPeriodoSchema.safeParse({ de: '2024-01', ate: '2025-12' }).success).toBe(true);
    expect(filtrosPeriodoSchema.safeParse({ de: '2024-01', ate: '2026-01' }).success).toBe(false);
    expect(filtrosPeriodoSchema.safeParse({ de: '2026-13', ate: '2026-01' }).success).toBe(false);
    expect(
      filtrosGastosSchema.safeParse({ de: '2026-01', ate: '2026-01', agrupar: 'mes', empresa: 'x' })
        .success,
    ).toBe(false);
    expect(mesesEntre('2025-11', '2026-02')).toBe(4);
  });
});
