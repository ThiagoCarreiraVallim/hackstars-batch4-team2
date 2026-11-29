import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../indicadores/api';
import { AGORA, configTeste } from './__fixtures__/dados';
import { configPadrao } from './config';
import { carregarPaginaVisao } from './pagina';
import { codificarVisao } from './url';

const fora = {
  gastos: vi.fn().mockRejectedValue(new ApiError(404, 'x')),
  bloqueios: vi.fn().mockRejectedValue(new ApiError(404, 'x')),
};

describe('carregarPaginaVisao', () => {
  it('sem ?v= abre a visão padrão; com ?v= reabre a mesma visão', async () => {
    const visoes = { listar: vi.fn().mockResolvedValue([]) } as never;
    const padrao = await carregarPaginaVisao({
      busca: {},
      agora: AGORA,
      simulada: true,
      indicadores: fora,
      visoes,
    });
    expect(padrao.config).toEqual(configPadrao(AGORA));
    expect(padrao.resultado.ok).toBe(true);
    expect(padrao.atalhos).toHaveLength(3);
    expect(padrao.meses[0]).toBe('2026-03');
    const c = configTeste({ indicador: 'bloqueios', linhas: 'regra', colunas: null });
    const r = await carregarPaginaVisao({
      busca: { v: [codificarVisao(c)] },
      agora: AGORA,
      simulada: false,
      indicadores: fora,
      visoes,
    });
    expect(r.config).toEqual(c);
    expect(r.resultado).toEqual({ ok: false, motivo: 'indisponivel' });
    expect(r.visoes).toEqual([]);
  });

  it('falha ao listar as visões salvas não derruba a tela', async () => {
    const r = await carregarPaginaVisao({
      busca: { v: 'lixo' },
      agora: AGORA,
      simulada: true,
      indicadores: fora,
      visoes: { listar: vi.fn().mockRejectedValue(new Error('fora')) } as never,
    });
    expect(r.visoes).toBeNull();
    expect(r.config).toEqual(configPadrao(AGORA));
  });
});
