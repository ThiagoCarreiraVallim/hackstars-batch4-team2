import { describe, expect, it, vi } from 'vitest';
import { DESENVOLVIMENTO } from '../auth/usuario-atual';
import type { IndicadoresRepositorio } from './indicadores.repositorio';
import { IndicadoresService } from './indicadores.service';

const A = '00000000-0000-4000-8000-00000000000a';
const B = '00000000-0000-4000-8000-00000000000b';

function repoFalso(mais: Partial<Record<keyof IndicadoresRepositorio, unknown>> = {}) {
  return {
    combustivel: vi.fn().mockResolvedValue([
      { mes: '2026-01', valor: 100.005, litros: 20.0004, quantidade: 2 },
      { mes: '2026-02', valor: 50, litros: 10, quantidade: 1 },
    ]),
    custos: vi.fn().mockResolvedValue([
      { mes: '2026-01', valor: 300, litros: null },
      { mes: '2026-02', valor: 900, litros: null },
    ]),
    origemPlanilha: vi.fn().mockResolvedValue({ manutencao: true, locacao: false }),
    bloqueios: vi.fn().mockResolvedValue([]),
    empresas: vi.fn().mockResolvedValue([]),
    opcoes: vi.fn().mockResolvedValue({ empresas: [], filiais: [], departamentos: [] }),
    ...mais,
  } as Record<keyof IndicadoresRepositorio, ReturnType<typeof vi.fn>>;
}

describe('IndicadoresService', () => {
  it('gastos: junta combustível e custos pela chave, arredonda e ordena', async () => {
    const repo = repoFalso();
    const s = new IndicadoresService(repo as never, () => ({}));
    const r = await s.gastos({ de: '2026-01', ate: '2026-02', agrupar: 'mes' }, DESENVOLVIMENTO);
    expect(r.origem).toEqual({ combustivel: 'prime', manutencao: 'planilha', locacao: 'simulado' });
    expect(r.linhas).toEqual([
      { mes: '2026-01', valor: 400.01, litros: 20, quantidade: 2 },
      { mes: '2026-02', valor: 950, litros: 10, quantidade: 1 },
    ]);
    const f = repo.combustivel.mock.calls[0]![1];
    expect(f.inicio.toISOString()).toBe('2026-01-01T04:00:00.000Z');
    expect(f.fim.toISOString()).toBe('2026-03-01T04:00:00.000Z');
    expect(f.competenciaFim.toISOString()).toBe('2026-03-01T00:00:00.000Z');
    expect(repo.custos.mock.calls[0]![2]).toEqual({ manutencao: true, locacao: false });
  });

  it('gastos sem mes: ordena por valor; dezembro vira janeiro no fim', async () => {
    const repo = repoFalso({
      combustivel: vi.fn().mockResolvedValue([{ categoria: 'combustivel', valor: 10, litros: 1 }]),
      custos: vi.fn().mockResolvedValue([{ categoria: 'locacao', valor: 20, litros: null }]),
    });
    const s = new IndicadoresService(repo as never, () => ({}));
    const r = await s.gastos(
      { de: '2025-12', ate: '2025-12', agrupar: 'categoria' },
      DESENVOLVIMENTO,
    );
    expect(r.linhas.map((l) => l.categoria)).toEqual(['locacao', 'combustivel']);
    expect(r.linhas[0]).toMatchObject({ litros: null, quantidade: null });
    expect(repo.combustivel.mock.calls[0]![1].fim.toISOString()).toBe('2026-01-01T04:00:00.000Z');
  });

  it('escopo ∩ query: interseção vazia não consulta o banco', async () => {
    const repo = repoFalso();
    const s = new IndicadoresService(repo as never, () => ({ empresaIds: [A] }));
    const r = await s.gastos(
      { de: '2026-01', ate: '2026-01', agrupar: 'mes', empresa: B },
      DESENVOLVIMENTO,
    );
    expect(r.linhas).toEqual([]);
    expect(repo.combustivel).not.toHaveBeenCalled();
    expect(
      (
        await s.bloqueios(
          { de: '2026-01', ate: '2026-01', agrupar: 'mes', empresa: B },
          DESENVOLVIMENTO,
        )
      ).linhas,
    ).toEqual([]);
    expect((await s.empresas({ de: '2026-01', ate: '2026-01' }, DESENVOLVIMENTO)).meses).toBe(1);

    await s.gastos(
      { de: '2026-01', ate: '2026-01', agrupar: 'mes', empresa: `${A},${B}` },
      DESENVOLVIMENTO,
    );
    expect(repo.combustivel.mock.calls[0]![1].empresaIds).toEqual([A]);
  });

  it('bloqueios: regra pelo código, pelo texto do Prime ou outro (rótulo = motivo mais frequente)', async () => {
    const repo = repoFalso({
      bloqueios: vi.fn().mockResolvedValue([
        {
          codigoBloqueio: 'capacidade_tanque',
          mensagemPrime: null,
          motivoRecusa: null,
          quantidade: 2,
        },
        {
          codigoBloqueio: null,
          mensagemPrime: 'Media/Km Veiculo em Restr',
          motivoRecusa: null,
          quantidade: 3,
        },
        { codigoBloqueio: null, mensagemPrime: 'MEDIA KM fora', motivoRecusa: null, quantidade: 1 },
        {
          codigoBloqueio: null,
          mensagemPrime: 'Texto novo',
          motivoRecusa: 'Saldo insuficiente',
          quantidade: 4,
        },
        {
          codigoBloqueio: null,
          mensagemPrime: null,
          motivoRecusa: 'Cartão vencido',
          quantidade: 1,
        },
        { codigoBloqueio: 'regra_local', mensagemPrime: null, motivoRecusa: null, quantidade: 1 },
      ]),
    });
    const s = new IndicadoresService(repo as never, () => ({}));
    const r = await s.bloqueios(
      { de: '2026-01', ate: '2026-01', agrupar: 'regra' },
      DESENVOLVIMENTO,
    );
    expect(r.linhas).toEqual([
      { regra: 'outro', regraRotulo: 'Saldo insuficiente', quantidade: 5 },
      { regra: 'media_km', regraRotulo: 'Média de km/l fora da faixa do veículo', quantidade: 4 },
      { regra: 'capacidade_tanque', regraRotulo: 'Capacidade do tanque excedida', quantidade: 2 },
      { regra: 'regra_local', regraRotulo: 'Regra local', quantidade: 1 },
    ]);
  });

  it('empresas: média mensal pelo nº de meses; opções pelo escopo', async () => {
    const repo = repoFalso({
      empresas: vi.fn().mockResolvedValue([
        {
          empresaId: A,
          empresa: 'Empresa A',
          veiculos: 3,
          ativos: 2,
          proprios: 1,
          locados: 2,
          condutores: 4,
          abastecimentos: 10,
          bloqueios: 1,
          gasto: 1200.004,
        },
      ]),
    });
    const s = new IndicadoresService(repo as never, () => ({ filialIds: [B] }));
    const r = await s.empresas({ de: '2026-01', ate: '2026-12' }, DESENVOLVIMENTO);
    expect(r.meses).toBe(12);
    expect(r.empresas[0]).toMatchObject({ gasto: 1200, mediaMensal: 100 });
    await s.opcoes(DESENVOLVIMENTO);
    expect(repo.opcoes).toHaveBeenCalledWith({ filialIds: [B] });
  });
});
