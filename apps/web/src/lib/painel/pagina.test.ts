import { describe, expect, it, vi } from 'vitest';
import type { IndicadoresApi } from '../indicadores/api';
import { AGORA, EMP_A, dadosFixture } from './__fixtures__/dados';
import { carregarPagina } from './pagina';

function api(falha = false) {
  const d = dadosFixture();
  return {
    gastos: falha
      ? vi.fn().mockRejectedValue(new Error('fora do ar'))
      : vi.fn().mockResolvedValue(d.gastos),
    bloqueios: vi.fn().mockResolvedValue(d.bloqueios),
    opcoes: vi.fn().mockResolvedValue(d.opcoes),
    empresas: vi.fn().mockResolvedValue(d.empresas),
  } as unknown as IndicadoresApi;
}

describe('carregarPagina', () => {
  it('monta contexto e props da barra de filtros', async () => {
    const p = await carregarPagina(api(), { empresa: EMP_A }, { papeis: ['gestao_frota'] }, AGORA);
    if (!p.ok) throw new Error('esperava ok');
    expect(p.ctx.local).toBe('filial');
    expect(p.filtro.resumo).toBe('Empresa A · 12 meses completos');
    // empresa conta no botão do topo (filtro global), não no "Filtros (n)" da tela
    expect(p.filtro.ativos).toBe(0);
    expect(p.filtro.atalhos).toHaveLength(3);
    expect(p.escopo.travado).toBe(false);
  });

  it('gestor de filial fica travado; erro da API vira ok: false', async () => {
    const g = await carregarPagina(api(), { empresa: EMP_A }, { papeis: ['gestor_filial'] }, AGORA);
    expect(g.ok && g.escopo.travado).toBe(true);
    expect(g.ok && g.filtros.empresa).toEqual([]);
    const e = await carregarPagina(api(true), {}, null, AGORA);
    expect(e.ok).toBe(false);
  });
});
