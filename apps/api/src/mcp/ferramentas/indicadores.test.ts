import { describe, expect, it, vi } from 'vitest';
import { FROTA, GESTOR, F_SINOP, F_SORRISO, porNome, rodar } from '../../__fixtures__/mcp';
import type { EconomiaService } from '../../economia/economia.service';
import type { IndicadoresService } from '../../indicadores/indicadores.service';
import { ferramentasIndicadores } from './indicadores';

const E1 = 'e1000000-0000-4000-8000-000000000001';
const E2 = 'e1000000-0000-4000-8000-000000000002';

function montar() {
  const indicadores = {
    gastos: vi.fn().mockResolvedValue({
      linhas: [
        {
          filial: 'Sinop',
          filialId: F_SINOP,
          categoria: 'combustivel',
          combustivel: 'diesel',
          valor: 100.555,
          litros: 20,
        },
        {
          filial: 'Sinop',
          filialId: F_SINOP,
          categoria: 'combustivel',
          combustivel: 'gasolina',
          valor: 50,
          litros: 10,
        },
        {
          filial: 'Sinop',
          filialId: F_SINOP,
          categoria: 'manutencao',
          combustivel: null,
          valor: 300.1,
          litros: null,
        },
      ],
      origem: { combustivel: 'prime', manutencao: 'simulado', locacao: 'simulado' },
    }),
    bloqueios: vi.fn().mockResolvedValue({
      linhas: [
        { regra: 'capacidade_tanque', regraRotulo: 'Capacidade do tanque', quantidade: 3 },
        { regra: 'outro', regraRotulo: 'Outro motivo', quantidade: 1 },
      ],
    }),
    opcoes: vi.fn().mockResolvedValue({
      empresas: [
        { id: E1, codigo: '01', nome: 'Amazônia Máquinas' },
        { id: E2, codigo: '02', nome: 'Araguaia' },
      ],
      filiais: [
        { id: F_SINOP, nome: 'AM Sinop', unidadePrime: null, cidade: 'Sinop', empresaId: E1 },
      ],
      departamentos: [
        { id: 'd1000000-0000-4000-8000-000000000001', codigo: 'S', nome: 'Serviços' },
      ],
    }),
  };
  const economia = {
    economia: vi.fn().mockResolvedValue({
      de: '2026-10',
      ate: '2026-10',
      mesCidade: '2026-10',
      kpis: {
        gasto: 1000.5,
        economiaConservadora: 30.255,
        economiaMaxima: 50,
        percentualConservadora: 3,
        percentualMaxima: 5,
      },
      porMes: [],
      porCidade: [
        {
          cidade: 'Sinop',
          combustivel: 'diesel',
          litrosMes: 100,
          precoMedioPago: 6.3,
          menorPrecoHoje: 6,
          postoMaisBarato: 'Posto X',
          economiaMes: 30,
        },
      ],
      cobertura: { abastecimentosComReferencia: 9, total: 10 },
    }),
  };
  const lista = ferramentasIndicadores({
    indicadores: indicadores as unknown as IndicadoresService,
    economia: economia as unknown as EconomiaService,
  });
  return { lista, indicadores, economia };
}

describe('ferramentas de indicadores', () => {
  it('gastos_por_periodo: barras em centavos por grupo e categoria, filtros passados ao C3', async () => {
    const { lista, indicadores } = montar();
    const r = await rodar(
      porNome(lista, 'gastos_por_periodo'),
      { de: '2026-10', ate: '2026-10', agrupar: 'filial', filial_id: F_SINOP },
      GESTOR,
    );
    expect(indicadores.gastos).toHaveBeenCalledWith(
      expect.objectContaining({
        de: '2026-10',
        ate: '2026-10',
        filialId: F_SINOP,
        agrupar: 'filial,categoria,combustivel',
      }),
      GESTOR,
    );
    expect(r.artefato).toMatchObject({
      kind: 'bars',
      unit: 'centavos',
      simulado: true,
      bars: [
        { label: 'Sinop', value: 15056, series: 'Combustível', id: F_SINOP },
        { label: 'Sinop', value: 30010, series: 'Manutenção', id: F_SINOP },
      ],
    });
    expect(r.resumo).toContain('R$ 450,66');
  });

  it('gastos_por_periodo: combustível filtra só aquele combustível; sem período usa o mês atual', async () => {
    const { lista, indicadores } = montar();
    const r = await rodar(porNome(lista, 'gastos_por_periodo'), { combustivel: 'diesel' });
    expect(indicadores.gastos.mock.calls[0]![0]).toMatchObject({ de: '2026-11', ate: '2026-11' });
    expect(r.artefato).toMatchObject({ title: 'Gasto com diesel', bars: [{ value: 10056 }] });
    expect(r.artefato).not.toHaveProperty('simulado');
    expect(r.resumo).toContain('20,0 L');
  });

  it('gastos_por_periodo: sem linhas diz que não achou', async () => {
    const { lista, indicadores } = montar();
    indicadores.gastos.mockResolvedValueOnce({
      linhas: [],
      origem: { combustivel: 'prime', manutencao: 'planilha', locacao: 'planilha' },
    });
    const r = await rodar(porNome(lista, 'gastos_por_periodo'), { de: '2026-01' });
    expect(r.resumo).toMatch(/Nenhum gasto/);
  });

  it('gastos_por_periodo: período inválido vira erro de entrada', () => {
    const { lista } = montar();
    expect(() => porNome(lista, 'gastos_por_periodo').entrada.parse({ de: '10/2026' })).toThrow();
  });

  it('bloqueios_por_periodo: barras de quantidade pela regra', async () => {
    const { lista, indicadores } = montar();
    const r = await rodar(porNome(lista, 'bloqueios_por_periodo'), {
      de: '2026-09',
      ate: '2026-10',
    });
    expect(indicadores.bloqueios.mock.calls[0]![0]).toMatchObject({ agrupar: 'regra' });
    expect(r.artefato).toMatchObject({
      unit: 'quantidade',
      bars: [
        { label: 'Capacidade do tanque', value: 3 },
        { label: 'Outro motivo', value: 1 },
      ],
    });
    expect(r.resumo).toContain('4 abastecimentos recusados');
    indicadores.bloqueios.mockResolvedValueOnce({ linhas: [] });
    expect((await rodar(porNome(lista, 'bloqueios_por_periodo'), {})).resumo).toMatch(/Nenhum/);
  });

  it('economia_combustivel: métrica em centavos com as comparações', async () => {
    const { lista, economia } = montar();
    const r = await rodar(
      porNome(lista, 'economia_combustivel'),
      { de: '2026-10', ate: '2026-10', empresa_id: E1 },
      FROTA,
    );
    expect(economia.economia.mock.calls[0]![0]).toMatchObject({ empresa: [E1] });
    expect(r.artefato).toMatchObject({
      kind: 'metric',
      value: 3026,
      unit: 'centavos',
      compare: [
        { label: 'Gasto com combustível', value: 100050 },
        { label: 'Economia máxima', value: 5000 },
        { value: 3, unit: 'percentual' },
        { value: 5, unit: 'percentual' },
      ],
    });
    expect(r.resumo).toContain('Sinop/diesel R$ 30,00');
  });

  it('opcoes_filtro: ids no texto; gestor só vê empresas das filiais dele', async () => {
    const { lista } = montar();
    const f = porNome(lista, 'opcoes_filtro');
    const gestor = await rodar(f, {}, GESTOR);
    const empresas = (gestor.artefato as { items: { status: string }[] }).items.filter(
      (i) => i.status === 'empresa',
    );
    expect(empresas).toHaveLength(1);
    expect(gestor.resumo).toContain(F_SINOP);
    expect(gestor.resumo).not.toContain(E2);

    const frota = await rodar(f, { busca: 'arag' }, FROTA);
    expect(frota.artefato).toMatchObject({ total: 1, items: [{ id: E2 }] });
    const filial = await rodar(f, { busca: 'SINOP', tipo: 'filial' }, FROTA);
    expect(filial.artefato).toMatchObject({
      total: 1,
      items: [{ id: F_SINOP, subtitle: 'Sinop' }],
    });
    expect((await rodar(f, { busca: F_SORRISO }, FROTA)).resumo).toMatch(/Nada encontrado/);
  });

  it('opcoes_filtro: corta o texto e pede para refinar', async () => {
    const { lista, indicadores } = montar();
    indicadores.opcoes.mockResolvedValueOnce({
      empresas: [],
      filiais: Array.from({ length: 30 }, (_, i) => ({
        id: `7a000000-0000-4000-8000-0000000001${String(i).padStart(2, '0')}`,
        nome: `Unidade ${i}`,
        unidadePrime: null,
        cidade: `Cidade ${i}`,
        empresaId: null,
      })),
      departamentos: [],
    });
    const r = await rodar(porNome(lista, 'opcoes_filtro'), {}, FROTA);
    expect(r.resumo).toMatch(/e mais \d+ \(refine com busca\)\.$/);
    expect(r.resumo.length).toBeLessThanOrEqual(600);
  });
});
