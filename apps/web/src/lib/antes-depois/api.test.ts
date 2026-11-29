import { describe, expect, it, vi } from 'vitest';
import { INDICADORES_API, indicadores } from './__fixtures__/indicadores';
import { buscarIndicadores, indicadoresSchema } from './api';

describe('API do antes × depois', () => {
  it('converte para camelCase com parte/total/pct e datas', () => {
    expect(indicadores()).toEqual({
      checklistsEmDia: { parte: 112, total: 137, pct: 82 },
      chamadosComResponsavel: { parte: 9, total: 12, pct: 75 },
      chamadosNoPrazo: { parte: 10, total: 12, pct: 83 },
      periodoChamados: {
        de: new Date('2026-10-29T16:00:00.000Z'),
        ate: new Date('2026-11-28T16:00:00.000Z'),
      },
      atualizadoEm: new Date('2026-11-28T16:00:00.000Z'),
      simulado: true,
    });
    expect(indicadoresSchema.safeParse({ ...INDICADORES_API, simulado: 'sim' }).success).toBe(
      false,
    );
  });

  it('chama GET /antes-depois/indicadores com os filtros', async () => {
    const get = vi.fn().mockResolvedValue(indicadores());
    await buscarIndicadores({ get }, { filialId: 'f1', departamento: 'd1' });
    expect(get).toHaveBeenCalledWith('/antes-depois/indicadores', indicadoresSchema, {
      filial_id: 'f1',
      departamento: 'd1',
    });
    await buscarIndicadores({ get });
    expect(get).toHaveBeenLastCalledWith('/antes-depois/indicadores', indicadoresSchema, {
      filial_id: undefined,
      departamento: undefined,
    });
  });
});
