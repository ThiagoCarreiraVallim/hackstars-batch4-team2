import { describe, expect, it } from 'vitest';
import {
  COLUNAS_DASHBOARD,
  LAYOUT_PADRAO,
  MAX_ARGUMENTOS_WIDGET,
  TAMANHO_PADRAO_WIDGET,
  aplicarFiltrosAoWidget,
  argumentosWidgetSchema,
  compartilhadoComSchema,
  dadosDashboardSchema,
  ferramentaViraWidget,
  filtrosDashboardSchema,
  layoutDashboardSchema,
  nomeDashboardSchema,
  ordemNoCelular,
  podeUsarDashboards,
  posicaoWidgetSchema,
  proximaPosicao,
  widgetAtualizacaoSchema,
  widgetNovoSchema,
  aplicarVisualAoArtefato,
  kindTemVisual,
} from './dashboards';

const EMPRESA = '7a000000-0000-4000-8000-0000000000e1';
const FILIAL = '7a000000-0000-4000-8000-000000000001';
const SETOR = '7a000000-0000-4000-8000-0000000000d1';

describe('quem e o quê vira widget', () => {
  it('papéis do assistente usam dashboards; condutor não', () => {
    expect(podeUsarDashboards(['gestor_filial'])).toBe(true);
    expect(podeUsarDashboards(['diretoria', 'condutor'])).toBe(true);
    expect(podeUsarDashboards(['financeiro'])).toBe(false);
    expect(podeUsarDashboards(['condutor'])).toBe(false);
    expect(podeUsarDashboards([])).toBe(false);
  });

  it('arquivo e busca de ids não viram widget', () => {
    expect(ferramentaViraWidget('gastos_por_periodo', 'bars')).toBe(true);
    expect(ferramentaViraWidget('gerar_grafico', 'file')).toBe(false);
    expect(ferramentaViraWidget('qualquer', 'file')).toBe(false);
    expect(ferramentaViraWidget('opcoes_filtro', 'list')).toBe(false);
  });
});

describe('schemas', () => {
  it('nome com espaços nas pontas é cortado; vazio e longo não passam', () => {
    expect(nomeDashboardSchema.parse('  Diesel  ')).toBe('Diesel');
    expect(nomeDashboardSchema.safeParse('   ').success).toBe(false);
    expect(nomeDashboardSchema.safeParse('x'.repeat(61)).success).toBe(false);
  });

  it('posição dentro das 12 colunas', () => {
    expect(posicaoWidgetSchema.safeParse({ x: 6, y: 0, w: 6, h: 4 }).success).toBe(true);
    expect(posicaoWidgetSchema.safeParse({ x: 7, y: 0, w: 6, h: 4 }).success).toBe(false);
    expect(posicaoWidgetSchema.safeParse({ x: 0, y: 0, w: 0, h: 4 }).success).toBe(false);
    expect(posicaoWidgetSchema.safeParse({ x: 0.5, y: 0, w: 1, h: 4 }).success).toBe(false);
  });

  it('widget novo: argumentos padrão {}, nome de ferramenta em snake_case, tamanho limitado', () => {
    expect(widgetNovoSchema.parse({ ferramenta: 'nota_da_frota' })).toEqual({
      ferramenta: 'nota_da_frota',
      argumentos: {},
    });
    expect(widgetNovoSchema.safeParse({ ferramenta: 'Nota da frota' }).success).toBe(false);
    const grande = { busca: 'x'.repeat(MAX_ARGUMENTOS_WIDGET) };
    expect(argumentosWidgetSchema.safeParse(grande).success).toBe(false);
  });

  it('compartilhado só com papéis de gestão, sem repetir', () => {
    expect(compartilhadoComSchema.parse(['diretoria', 'diretoria', 'gestor_filial'])).toEqual([
      'diretoria',
      'gestor_filial',
    ]);
    expect(compartilhadoComSchema.safeParse(['condutor']).success).toBe(false);
  });

  it('layout padrão é válido', () => {
    expect(layoutDashboardSchema.parse(LAYOUT_PADRAO)).toEqual(LAYOUT_PADRAO);
    expect(LAYOUT_PADRAO.colunas).toBe(COLUNAS_DASHBOARD);
  });

  it('filtros: período na ordem certa', () => {
    expect(filtrosDashboardSchema.safeParse({ de: '2026-10', ate: '2026-11' }).success).toBe(true);
    expect(filtrosDashboardSchema.safeParse({ de: '2026-12', ate: '2026-11' }).success).toBe(false);
    expect(filtrosDashboardSchema.safeParse({ filialId: 'sinop' }).success).toBe(false);
  });

  it('dados: widget com artefato ou com erro', () => {
    const r = dadosDashboardSchema.safeParse({
      dashboard_id: 'd1',
      gerado_em: '2026-11-20T15:00:00.000Z',
      widgets: [
        {
          id: 'w1',
          ok: true,
          artefato: { kind: 'metric', title: 'Nota', value: 8, unit: 'pontos' },
        },
        { id: 'w2', ok: false, erro: { categoria: 'UNAUTHORIZED', mensagem: 'Sem permissão.' } },
      ],
    });
    expect(r.success).toBe(true);
  });
});

describe('proximaPosicao', () => {
  it('grade vazia: canto de cima', () => {
    expect(proximaPosicao([], TAMANHO_PADRAO_WIDGET.metric)).toEqual({ x: 0, y: 0, w: 4, h: 8 });
  });

  it('acha a vaga ao lado e depois embaixo', () => {
    const ocupadas = [{ x: 0, y: 0, w: 6, h: 4 }];
    expect(proximaPosicao(ocupadas, { w: 6, h: 4 })).toEqual({ x: 6, y: 0, w: 6, h: 4 });
    const cheia = [...ocupadas, { x: 6, y: 0, w: 6, h: 4 }];
    expect(proximaPosicao(cheia, { w: 12, h: 2 })).toEqual({ x: 0, y: 4, w: 12, h: 2 });
  });

  it('corta tamanho fora da grade', () => {
    expect(proximaPosicao([], { w: 40, h: 0 })).toEqual({ x: 0, y: 0, w: 12, h: 1 });
  });
});

describe('ordemNoCelular', () => {
  it('linha primeiro, depois coluna', () => {
    const w = (id: string, x: number, y: number) => ({ id, posicao: { x, y, w: 1, h: 1 } });
    expect(ordemNoCelular([w('c', 0, 5), w('b', 6, 0), w('a', 0, 0)]).map((i) => i.id)).toEqual([
      'a',
      'b',
      'c',
    ]);
  });
});

describe('aplicarFiltrosAoWidget', () => {
  const area = ['de', 'ate', 'empresaId', 'filialId', 'departamentoId', 'agrupar'];

  it('troca área e período só no que a ferramenta aceita', () => {
    const r = aplicarFiltrosAoWidget(
      area,
      { agrupar: 'filial', filialId: 'antiga', de: '2026-01', ate: '2026-01' },
      {
        empresaId: EMPRESA,
        filialId: FILIAL,
        departamentoId: SETOR,
        de: '2026-10',
        ate: '2026-11',
      },
    );
    expect(r).toEqual({
      agrupar: 'filial',
      empresaId: EMPRESA,
      filialId: FILIAL,
      departamentoId: SETOR,
      de: '2026-10',
      ate: '2026-11',
    });
  });

  it('ferramenta sem a chave fica como foi salva', () => {
    const args = { cidade: 'Sinop' };
    expect(aplicarFiltrosAoWidget(['cidade', 'produto'], args, { filialId: FILIAL })).toEqual(args);
  });

  it('período com um lado só vale para os dois; `mes` recebe o fim', () => {
    expect(aplicarFiltrosAoWidget(area, {}, { de: '2026-10' })).toEqual({
      de: '2026-10',
      ate: '2026-10',
    });
    expect(
      aplicarFiltrosAoWidget(
        ['mes', 'filialId'],
        { mes: '2026-01' },
        { de: '2026-09', ate: '2026-10' },
      ),
    ).toEqual({ mes: '2026-10' });
    expect(aplicarFiltrosAoWidget(['mes'], {}, { de: '2026-09' })).toEqual({ mes: '2026-09' });
  });

  it('sem filtro, nada muda', () => {
    expect(aplicarFiltrosAoWidget(area, { de: '2026-01' }, {})).toEqual({ de: '2026-01' });
  });
});

describe('tipo de gráfico do widget (#134)', () => {
  it('widget novo aceita um tipo da lista; o update aceita null para voltar ao padrão', () => {
    expect(
      widgetNovoSchema.parse({ ferramenta: 'gastos_por_periodo', visual: 'donut' }),
    ).toMatchObject({
      visual: 'donut',
    });
    expect(widgetNovoSchema.safeParse({ ferramenta: 'x_y', visual: 'bolha' }).success).toBe(false);
    expect(widgetAtualizacaoSchema.parse({ visual: null })).toEqual({ visual: null });
    expect(widgetAtualizacaoSchema.parse({ visual: 'radar' })).toEqual({ visual: 'radar' });
    expect(widgetAtualizacaoSchema.safeParse({}).success).toBe(false);
    expect(widgetAtualizacaoSchema.parse({ titulo: ' Diesel ' })).toEqual({ titulo: 'Diesel' });
  });

  it('só bars e series levam o tipo para o artefato', () => {
    const barras = { kind: 'bars' as const, title: 'G', unit: 'centavos' as const, bars: [] };
    expect(aplicarVisualAoArtefato(barras, 'pizza')).toEqual({ ...barras, visual: 'pizza' });
    expect(aplicarVisualAoArtefato(barras, null)).toBe(barras);
    const metric = { kind: 'metric' as const, title: 'N', value: 1, unit: 'pontos' as const };
    expect(aplicarVisualAoArtefato(metric, 'pizza')).toBe(metric);
    expect(kindTemVisual('series')).toBe(true);
    expect(kindTemVisual('report')).toBe(false);
  });
});
