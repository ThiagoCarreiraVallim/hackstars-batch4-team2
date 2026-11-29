import { describe, expect, it, vi } from 'vitest';
import type { z } from 'zod';
import { ApiError, type IndicadoresApi } from '../metas/api';
import { RESULTADO } from '../metas/__fixtures__/respostas';
import {
  carregarRelatorios,
  compararOrcado,
  consultaOrcamento,
  lerAba,
  montarOrcado,
  resumoOrcamentoSchema,
} from './tela';

const AGORA = new Date('2026-11-28T12:00:00Z');
const F1 = '7a000000-0000-4000-8000-000000000001';
const F2 = '7a000000-0000-4000-8000-000000000002';

const ORIGEM = { combustivel: 'prime', manutencao: 'planilha', locacao: 'simulado' };
const RESPOSTAS: Record<string, (q: Record<string, string | undefined>) => unknown> = {
  '/empresas': () => [{ id: 'e1', nome: 'Amazônia' }],
  '/filiais': () => [{ id: F1, nome: 'AMZ Sinop', cidade: 'Sinop', empresa_id: 'e1' }],
  '/departamentos': () => [{ id: 'd1', nome: 'Serviços' }],
  '/indicadores/gastos': (q) =>
    q.agrupar === 'mes,categoria'
      ? {
          linhas: [
            { mes: '2026-11', categoria: 'combustivel', valor: 1_000 },
            { mes: '2026-11', categoria: 'manutencao', valor: 500 },
            { mes: '2026-09', categoria: 'locacao', valor: 250 },
          ],
          origem: ORIGEM,
        }
      : {
          linhas: [
            { filial: 'Sinop', filial_id: F1, categoria: 'combustivel', valor: 300 },
            { filial: 'Sorriso', filial_id: F2, categoria: 'combustivel', valor: 900 },
            { filial: 'Sinop', filial_id: F1, categoria: 'locacao', valor: 100 },
          ],
          origem: ORIGEM,
        },
  '/orcamentos/resumo': () => ({
    ano: 2026,
    total: { previsto: 3_000, realizado: 2_100, previsto_apurado: 2_000 },
    grupos: [
      {
        area: 'Serviços',
        categoria: 'combustivel_diesel',
        previsto: 1_000,
        realizado: 1_100,
        previsto_apurado: 1_000,
      },
      {
        area: 'Serviços',
        categoria: 'locacao_automovel',
        previsto: 1_000,
        realizado: 1_000,
        previsto_apurado: 1_000,
      },
      {
        area: 'Peças',
        categoria: 'manutencao_frota',
        previsto: 1_000,
        realizado: 0,
        previsto_apurado: 0,
      },
      { area: 'Peças', categoria: 'desconhecida', previsto: 9, realizado: 9, previsto_apurado: 9 },
    ],
  }),
  '/metas/resultado': () => RESULTADO,
  '/indicadores/bloqueios': (q) =>
    q.agrupar === 'regra'
      ? {
          linhas: [
            { regra: 'checklist', regra_rotulo: 'Checklist vencido', quantidade: 3 },
            { regra: 'cota', regra_rotulo: 'Cota estourada', quantidade: 5 },
          ],
        }
      : {
          linhas: [
            { veiculo: 'QBA1D23', filial: 'Sinop', quantidade: 3 },
            { veiculo: 'RAB2C34', filial: 'Sinop', quantidade: 5 },
          ],
        },
};

function apiFalsa() {
  const get = vi.fn(
    async (caminho: string, schema: z.ZodType, consulta: Record<string, string | undefined> = {}) =>
      schema.parse(RESPOSTAS[caminho]!(consulta)),
  );
  return { api: { get } as unknown as IndicadoresApi, get };
}

describe('relatórios pela API', () => {
  it('aba da URL', () => {
    expect(lerAba('bloqueios')).toBe('bloqueios');
    expect(lerAba(['orcamento'])).toBe('orcamento');
    expect(lerAba('x')).toBe('gastos');
  });

  it('gastos: total por categoria e série com todos os meses do período', async () => {
    const { api, get } = apiFalsa();
    const r = await carregarRelatorios(api, 'gastos', { periodo: '3m', filial_id: F1 }, AGORA);
    if (!r.ok || r.dados.aba !== 'gastos') throw new Error('esperava gastos');
    expect(get).toHaveBeenCalledWith('/indicadores/gastos', expect.anything(), {
      de: '2026-09',
      ate: '2026-11',
      empresa: undefined,
      cidade: undefined,
      filial_id: F1,
      departamento: undefined,
      agrupar: 'mes,categoria',
    });
    expect(r.rotuloPeriodo).toBe('set/26 a nov/26');
    expect(r.dados.gastos.total).toEqual({
      combustivel: 1_000,
      manutencao: 500,
      locacao: 250,
      gasto: 1_750,
    });
    expect(r.dados.gastos.serie.map((s) => [s.mes, s.gasto])).toEqual([
      ['2026-09', 250],
      ['2026-10', 0],
      ['2026-11', 1_500],
    ]);
    expect(r.opcoes.filiais[0]).toMatchObject({ cidade: 'Sinop' });
  });

  it('filiais: ordenado pelo maior gasto', async () => {
    const r = await carregarRelatorios(apiFalsa().api, 'filiais', {}, AGORA);
    if (!r.ok || r.dados.aba !== 'filiais') throw new Error('esperava filiais');
    expect(r.dados.filiais.map((f) => [f.filial, f.gasto, f.locacao])).toEqual([
      ['Sorriso', 900, 0],
      ['Sinop', 400, 100],
    ]);
  });

  it('orçado × realizado: grupos de categoria por área, desvio do apurado', async () => {
    const { api, get } = apiFalsa();
    const r = await carregarRelatorios(api, 'orcamento', { periodo: 'ano' }, AGORA);
    if (!r.ok || r.dados.aba !== 'orcamento') throw new Error('esperava orçamento');
    expect(get).toHaveBeenCalledWith(
      '/orcamentos/resumo',
      expect.anything(),
      expect.objectContaining({ ano: '2026', de_mes: '2026-01', ate_mes: '2026-11' }),
    );
    const o = r.dados.orcado;
    expect(o.linhas.map((l) => l.area)).toEqual(['Peças', 'Serviços']);
    expect(o.linhas[1]!.combustivel).toMatchObject({ desvio: 100, pctMeta: 1.1, tom: 'critico' });
    expect(o.linhas[0]!.manutencao).toMatchObject({ pctMeta: null, tom: 'neutro' });
    expect(o.total.geral).toMatchObject({ previsto: 3_000, realizado: 2_100, desvio: 100 });
  });

  it('período que cruza o ano: o orçamento começa em janeiro de "ate"', () => {
    const jan = new Date('2027-01-15T12:00:00Z');
    expect(consultaOrcamento({ periodo: '3m' }, jan)).toMatchObject({
      consulta: { ano: '2027', de_mes: '2027-01', ate_mes: '2027-01' },
      rotulo: 'jan/27',
    });
    // a API do orçamento aceita uma empresa só
    expect(consultaOrcamento({ periodo: 'mes', empresa: F1 }, AGORA).consulta.empresa_id).toBe(F1);
    expect(
      consultaOrcamento({ periodo: 'mes', empresa: `${F1},${F2}` }, AGORA).consulta.empresa_id,
    ).toBeUndefined();
    expect(compararOrcado({ previsto: 100, realizado: 103, apurado: 100 }).tom).toBe('atencao');
    expect(compararOrcado({ previsto: 100, realizado: 90, apurado: 100 }).tom).toBe('sucesso');
    expect(
      montarOrcado(
        resumoOrcamentoSchema.parse({
          ano: 2026,
          total: { previsto: 0, realizado: 0, previsto_apurado: 0 },
          grupos: [],
        }),
        'x',
      ).linhas,
    ).toEqual([]);
  });

  it('metas por filial e bloqueios por motivo e veículo', async () => {
    const metas = await carregarRelatorios(apiFalsa().api, 'metas', {}, AGORA);
    if (!metas.ok || metas.dados.aba !== 'metas') throw new Error('esperava metas');
    expect(metas.dados.metas.length).toBeGreaterThan(0);
    const b = await carregarRelatorios(apiFalsa().api, 'bloqueios', {}, AGORA);
    if (!b.ok || b.dados.aba !== 'bloqueios') throw new Error('esperava bloqueios');
    expect(b.dados.bloqueios).toMatchObject({ total: 8, veiculos: 2 });
    expect(b.dados.bloqueios.porMotivo[0]).toEqual({ motivo: 'Cota estourada', total: 5 });
    expect(b.dados.bloqueios.porVeiculo[0]).toMatchObject({ placa: 'RAB2C34', total: 5 });
  });

  it('erro da API vira mensagem', async () => {
    const { api, get } = apiFalsa();
    get.mockRejectedValueOnce(new ApiError(403, 'Sem acesso.'));
    expect(await carregarRelatorios(api, 'gastos', {}, AGORA)).toEqual({
      ok: false,
      erro: 'Sem acesso.',
    });
    get.mockRejectedValue(new Error('x'));
    expect(await carregarRelatorios(api, 'gastos', {}, AGORA)).toMatchObject({ ok: false });
  });
});
