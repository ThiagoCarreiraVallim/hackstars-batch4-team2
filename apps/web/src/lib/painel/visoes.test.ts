import { describe, expect, it } from 'vitest';
import { AGORA, EMP_A, FIL_1, dadosFixture } from './__fixtures__/dados';
import { periodoDe } from './periodo';
import {
  ehIndicador,
  hrefDetalhe,
  itemLocal,
  porSetor,
  porUnidade,
  rankingRegras,
  totaisPorCategoria,
  visaoEscolhida,
  visoesDoWidget,
  type ContextoPainel,
} from './visoes';

const ctx = (mais: Partial<ContextoPainel> = {}): ContextoPainel => ({
  dados: dadosFixture(),
  local: 'empresa',
  busca: { aba: 'gasto', v_total: 'geral' },
  ...mais,
});

describe('visões dos widgets (WVIEWS)', () => {
  it('cada widget tem as visões listadas na issue e no v14', () => {
    const c = ctx();
    expect(visoesDoWidget('total', c).map((v) => v.rotulo)).toEqual([
      'Visão geral',
      'Mês a mês por tipo',
      'Total mês a mês',
      'Composição',
      'Mês a mês por combustível',
      'Próprio × locado',
      'Por empresa',
      'Por unidade',
      'Por setor',
    ]);
    expect(visoesDoWidget('combustivel', c).map((v) => v.rotulo)).toEqual([
      'Por combustível',
      'Mês a mês por combustível',
      'Litros',
      'Por empresa',
    ]);
    expect(visoesDoWidget('manutencao', c).map((v) => v.valor)).toEqual([
      'frota_cards',
      'mes_frota',
      'composicao',
      'local',
    ]);
    expect(visoesDoWidget('locacao', c).map((v) => v.valor)).toEqual(['evolucao', 'local']);
    expect(visoesDoWidget('bloqueios', c).map((v) => v.rotulo)).toEqual([
      'Por regra',
      'Por empresa',
      'Mês a mês',
      'Mês a mês por regra',
      'Por condutor',
      'Por veículo',
    ]);
  });

  it('barras por mês com drill para o detalhe do mês; mês corrente hachurado', () => {
    const v = visoesDoWidget('total', ctx()).find((x) => x.valor === 'mes_tipo')!;
    expect(v.grafico.tipo).toBe('barras');
    if (v.grafico.tipo !== 'barras') throw new Error();
    expect(v.grafico.dados).toHaveLength(12);
    expect(v.grafico.dados.at(-1)).toEqual({
      mes: 'out/26',
      combustivel: 1000,
      manutencao: 300,
      locacao: 0,
    });
    expect(v.grafico.mesParcial).toBeUndefined();
    expect(v.drill?.at(-1)).toEqual({
      rotulo: 'out/26',
      href: '/gastos/total?de=2026-10&ate=2026-10',
    });

    const comAtual = ctx({
      dados: dadosFixture({ periodo: periodoDe({ de: '2026-01', ate: '2026-11' }, AGORA) }),
    });
    const b = visoesDoWidget('bloqueios', comAtual).find((x) => x.valor === 'mes')!;
    expect(b.grafico.tipo === 'barras' && b.grafico.mesParcial).toBe('nov/26');
  });

  it('por local leva ao detalhe filtrado (drillLoc)', () => {
    const v = visoesDoWidget('combustivel', ctx()).find((x) => x.valor === 'local')!;
    expect(v.drill?.[0]).toEqual({
      rotulo: 'Empresa A',
      href: `/gastos/combustivel?empresa=${EMP_A}`,
    });
    const u = porUnidade(ctx());
    expect(u.drill?.[0]?.href).toBe(`/gastos/total?filial_id=${FIL_1}`);
    expect(u.grafico.tipo === 'horizontais' && u.grafico.dados[0]).toEqual({
      rotulo: 'AMAZ01',
      valor: 1700,
    });
    const s = porSetor(ctx());
    expect(s.grafico.tipo === 'horizontais' && s.grafico.dados.map((d) => d.rotulo)).toEqual([
      'Serviços',
      'Sem departamento',
    ]);
    expect(s.drill).toHaveLength(1);
    expect(
      itemLocal(ctx().dados, 'cidade')({ ...ctx().dados.gastos.linhas[0]!, cidade: null }),
    ).toBeNull();
    expect(
      itemLocal(ctx().dados, 'filial')({ ...ctx().dados.gastos.linhas[0]!, filialId: null }),
    ).toBeNull();
  });

  it('cards da visão geral com variação; composição e totais', () => {
    const geral = visoesDoWidget('total', ctx())[0]!;
    expect(geral.grafico.tipo === 'cards' && geral.grafico.cards[0]).toMatchObject({
      rotulo: 'Combustível',
      valor: 'R$ 1.500,00',
      href: '/gastos/combustivel',
    });
    const t = totaisPorCategoria(ctx().dados);
    expect(t.total).toBe(2000);
    expect(t.totalAntes).toBe(1400);
    const tipos = visoesDoWidget('combustivel', ctx())[0]!;
    expect(tipos.grafico.tipo === 'cards' && tipos.grafico.cards.map((c) => c.rotulo)).toEqual([
      'Gasolina',
      'Etanol',
      'Diesel',
    ]);
  });

  it('bloqueios: regras, condutor sem nome, visão escolhida pela URL', () => {
    const c = ctx();
    expect(rankingRegras(c.dados.bloqueios.linhas)).toEqual([
      { chave: 'media_km', rotulo: 'Média de km/l fora da faixa do veículo', valor: 3 },
      { chave: 'capacidade_tanque', rotulo: 'Capacidade do tanque excedida', valor: 1 },
    ]);
    const visoes = visoesDoWidget('bloqueios', c);
    expect(visaoEscolhida('bloqueios', visoes, { v_bloqueios: 'veiculo' }).valor).toBe('veiculo');
    expect(visaoEscolhida('bloqueios', visoes, { v_bloqueios: 'xpto' }).valor).toBe('regra');
    const cond = visoes.find((v) => v.valor === 'condutor')!;
    expect(
      cond.grafico.tipo === 'horizontais' && cond.grafico.dados.map((d) => d.rotulo),
    ).toContain('Sem condutor');
  });

  it('vazio sem linhas; helpers', () => {
    const vazio = ctx({
      dados: dadosFixture({
        gastos: {
          linhas: [],
          origem: { combustivel: 'prime', manutencao: 'simulado', locacao: 'simulado' },
        },
        bloqueios: { linhas: [] },
      }),
    });
    for (const w of ['total', 'combustivel', 'manutencao', 'locacao', 'bloqueios'] as const) {
      expect(visoesDoWidget(w, vazio).every((v) => v.vazio)).toBe(true);
    }
    expect(ehIndicador('total')).toBe(true);
    expect(ehIndicador('bloqueios')).toBe(false);
    expect(hrefDetalhe('bloqueios', { aba: 'x', de: '2026-01' })).toBe('/bloqueios?de=2026-01');
  });
});
