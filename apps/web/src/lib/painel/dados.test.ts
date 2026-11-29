import { describe, expect, it, vi } from 'vitest';
import type { IndicadoresApi } from '../indicadores/api';
import { AGORA, EMP_A } from './__fixtures__/dados';
import { AGRUPAR_BLOQUEIOS, AGRUPAR_GASTOS, carregarPainel } from './dados';
import { periodoDe } from './periodo';

function apiFalsa() {
  const origem = { combustivel: 'prime', manutencao: 'simulado', locacao: 'simulado' } as const;
  return {
    gastos: vi.fn().mockResolvedValue({ linhas: [], origem }),
    bloqueios: vi
      .fn()
      .mockResolvedValueOnce({ linhas: [] })
      .mockResolvedValueOnce({ linhas: [{ quantidade: 2 }, { quantidade: 3 }] }),
    opcoes: vi.fn().mockResolvedValue({ empresas: [], filiais: [], departamentos: [] }),
    empresas: vi.fn().mockResolvedValue({ meses: 12, empresas: [] }),
  };
}

describe('carregarPainel', () => {
  it('pede período atual por todas as dimensões, anterior por categoria e a base por empresa', async () => {
    const api = apiFalsa();
    const p = periodoDe({}, AGORA);
    const d = await carregarPainel(api as unknown as IndicadoresApi, { empresa: [EMP_A] }, p, {
      comEmpresas: true,
      agora: AGORA,
    });
    expect(api.gastos).toHaveBeenCalledWith(
      expect.objectContaining({ de: '2025-11', ate: '2026-10', empresa: [EMP_A] }),
      AGRUPAR_GASTOS,
    );
    expect(api.gastos).toHaveBeenCalledWith(
      expect.objectContaining({ de: '2024-11', ate: '2025-10' }),
      ['categoria'],
    );
    expect(api.bloqueios).toHaveBeenCalledWith(expect.anything(), AGRUPAR_BLOQUEIOS);
    expect(api.empresas).toHaveBeenCalledWith('2025-11', '2026-10');
    expect(d.bloqueiosAnterior).toBe(5);
    expect(d.empresas).toEqual({ meses: 12, empresas: [] });
  });

  it('sem a visão da rede não pede a base por empresa', async () => {
    const api = apiFalsa();
    const d = await carregarPainel(
      api as unknown as IndicadoresApi,
      { empresa: [] },
      periodoDe({}, AGORA),
      {
        comEmpresas: false,
        agora: AGORA,
      },
    );
    expect(api.empresas).not.toHaveBeenCalled();
    expect(d.empresas).toBeNull();
  });
});
