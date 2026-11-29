import { describe, expect, it, vi } from 'vitest';
import { ApiError, type IndicadoresApi } from '../metas/api';
import { CONCILIACAO, linhaApi } from './__fixtures__/resposta';
import {
  barrasConciliacao,
  carregarConciliacao,
  conciliacaoSchema,
  explicacoes,
  filtrarConciliacao,
  lerFiltros,
  linhaConciliacaoSchema,
  mesesRecentes,
  tomDesvio,
} from './tela';

const AGORA = new Date('2026-11-28T12:00:00Z');
const F_UNIDADE = '7a000000-0000-4000-8000-000000000001';
const F_SETOR = 'd0000000-0000-4000-8000-000000000001';
const dados = conciliacaoSchema.parse(CONCILIACAO);
const linha = (o: Record<string, unknown> = {}) => linhaConciliacaoSchema.parse(linhaApi(o));

describe('conciliação: dados e filtros', () => {
  it('converte a resposta para camelCase com datas', () => {
    expect(dados).toMatchObject({ mes: '2026-11', toleranciaPct: 10 });
    expect(dados.resumo.kmSemOs).toBe(100);
    expect(dados.fontes[0]!.importadoEm).toBeInstanceOf(Date);
    expect(dados.linhas[1]!.aprovacao).toMatchObject({
      justificativa: 'Atendimento interno sem OS',
    });
    expect(linha({ filial: null, departamento: null })).toMatchObject({
      filial: 'Sem filial',
      departamento: 'Sem departamento',
    });
  });

  it('lê a URL: mês válido, padrão o atual; "todos" desliga o filtro', () => {
    expect(lerFiltros({}, AGORA)).toEqual({
      mes: '2026-11',
      soDesvios: true,
      placa: undefined,
      global: { empresas: [] },
    });
    expect(lerFiltros({ mes: '2026-09', todos: '1', placa: 'X' }, AGORA)).toMatchObject({
      mes: '2026-09',
      soDesvios: false,
      placa: 'X',
    });
    // unidade e setor vêm do filtro global do topo
    expect(lerFiltros({ filial_id: F_UNIDADE, departamento: F_SETOR }, AGORA).global).toEqual({
      empresas: [],
      filialId: F_UNIDADE,
      departamento: F_SETOR,
    });
    expect(lerFiltros({ mes: '2026-13' }, AGORA).mes).toBe('2026-11');
    expect(mesesRecentes(AGORA, 3)).toEqual(['2026-11', '2026-10', '2026-09']);
  });

  it('só desvios pendentes; tom do desvio', () => {
    expect(filtrarConciliacao(dados.linhas, true).map((l) => l.placa)).toEqual(['QBA1D23']);
    expect(filtrarConciliacao(dados.linhas, false)).toHaveLength(2);
    expect(tomDesvio(null, 10)).toBe('neutro');
    expect(tomDesvio(5, 10)).toBe('sucesso');
    expect(tomDesvio(12, 10)).toBe('atencao');
    expect(tomDesvio(16, 10)).toBe('critico');
  });

  it('barras proporcionais e frases a partir dos desvios', () => {
    const b = barrasConciliacao(linha());
    expect(b.map((x) => x.km)).toEqual([2_000, 1_500, null, 1_800]);
    expect(b[0]!.largura).toBe(95);
    expect(b[2]!.largura).toBe(0);
    expect(explicacoes(linha())[0]).toContain('500 km a mais do que o rastreador');
    const casos: [string, number, string][] = [
      ['abastecido_x_rastreado', -300, 'Pode faltar km lançado no Prime'],
      ['faturado_x_rastreado', 200, 'As OS faturaram 200 km a mais'],
      ['faturado_x_rastreado', -432, '432 km rodados sem OS'],
      ['abastecido_x_faturado', 50, 'a mais do que o faturado em OS'],
      ['abastecido_x_faturado', -50, 'As OS faturaram 50 km a mais do que o hodômetro'],
    ];
    for (const [comparacao, diferenca_km, texto] of casos) {
      const l = linha({
        desvios: [{ comparacao, diferenca_km, diferenca_pct: 20, acima_da_tolerancia: true }],
      });
      expect(explicacoes(l)[0]).toContain(texto);
    }
    expect(explicacoes(linha({ status: 'dados_insuficientes', desvios: [] }))[0]).toContain(
      'Falta uma das fontes',
    );
    expect(explicacoes(linha({ status: 'ok', desvios: [] }))).toEqual([
      'As fontes batem dentro da tolerância.',
    ]);
  });
});

describe('carregarConciliacao', () => {
  it('busca o mês e trata o erro da API', async () => {
    const get = vi.fn().mockResolvedValue(dados);
    const api = { get } as unknown as IndicadoresApi;
    const r = await carregarConciliacao(api, { mes: '2026-10', soDesvios: true });
    expect(r.ok).toBe(true);
    expect(get).toHaveBeenCalledWith('/conciliacao', expect.anything(), {
      mes: '2026-10',
      filial_id: undefined,
      departamento_id: undefined,
    });
    await carregarConciliacao(api, {
      mes: '2026-10',
      soDesvios: true,
      global: { empresas: [], filialId: F_UNIDADE, departamento: F_SETOR },
    });
    expect(get).toHaveBeenLastCalledWith('/conciliacao', expect.anything(), {
      mes: '2026-10',
      filial_id: F_UNIDADE,
      departamento_id: F_SETOR,
    });
    get.mockRejectedValueOnce(new ApiError(403, 'Sem acesso.'));
    expect(await carregarConciliacao(api, { mes: '2026-10', soDesvios: true })).toEqual({
      ok: false,
      erro: 'Sem acesso.',
    });
    get.mockRejectedValueOnce(new Error('x'));
    expect(await carregarConciliacao(api, { mes: '2026-10', soDesvios: true })).toEqual({
      ok: false,
      erro: 'Não foi possível carregar a conciliação.',
    });
  });
});
