import type { EventoArtifact } from '@frota/domain';
import { describe, expect, it } from 'vitest';
import { BARS, FILE, METRIC, REPORT, evento } from '../assistente/__fixtures__/chat';
import type { ChamadaFerramenta, MensagemTela } from '../assistente/estado';
import {
  FERRAMENTA_MONTAR_GRAFICO,
  NOVO_DASHBOARD,
  chamadaDeOrigem,
  consultaDoCartao,
  entradaDaFixacao,
  fontesDaConversa,
} from './fixar';

const chamada = { id: 'call-metric', nome: 'gastos_por_periodo', args: { de: '2026-10' } };

describe('consultaDoCartao', () => {
  it('a consulta da chamada que gerou o cartão, com o título', () => {
    expect(consultaDoCartao(evento(METRIC), chamada)).toEqual({
      ferramenta: 'gastos_por_periodo',
      argumentos: { de: '2026-10' },
      titulo: 'Gasto com diesel',
    });
  });

  it('título longo é cortado em 80', () => {
    const longo = { ...evento(METRIC), title: 'x'.repeat(100) };
    expect(consultaDoCartao(longo, chamada)?.titulo).toHaveLength(80);
  });

  it('sem chamada, arquivo ou busca de ids: sem botão', () => {
    expect(consultaDoCartao(evento(METRIC), undefined)).toBeNull();
    expect(consultaDoCartao(evento(FILE), { ...chamada, nome: 'gerar_relatorio' })).toBeNull();
    expect(consultaDoCartao(evento(METRIC), { ...chamada, nome: 'opcoes_filtro' })).toBeNull();
  });
});

describe('entradaDaFixacao', () => {
  const consulta = { ferramenta: 'nota_da_frota', argumentos: {}, titulo: 'Nota' };

  it('dashboard escolhido ou novo, com o título digitado (ou o do cartão)', () => {
    expect(
      entradaDaFixacao(consulta, { destino: 'd1', novoNome: '', titulo: '  Nota da filial ' }),
    ).toEqual({
      ferramenta: 'nota_da_frota',
      argumentos: {},
      titulo: 'Nota da filial',
      dashboardId: 'd1',
    });
    expect(
      entradaDaFixacao(consulta, { destino: NOVO_DASHBOARD, novoNome: ' Semana ', titulo: '' }),
    ).toEqual({ ferramenta: 'nota_da_frota', argumentos: {}, titulo: 'Nota', novoNome: 'Semana' });
    expect(
      entradaDaFixacao(
        { ferramenta: 'f', argumentos: {} },
        { destino: 'd', novoNome: '', titulo: '' },
      ),
    ).toEqual({ ferramenta: 'f', argumentos: {}, dashboardId: 'd' });
  });
});

describe('tipo de gráfico no "Fixar no painel" (#134)', () => {
  const gastos = { id: 'c1', nome: 'gastos_por_periodo', args: { agrupar: 'filial' } };
  const montar = (fonte: string, id = 'c2') => ({
    id,
    nome: FERRAMENTA_MONTAR_GRAFICO,
    args: { fonte, tipo: 'pizza' },
  });
  const mensagem = (
    artefatos: EventoArtifact[],
    ferramentas: ChamadaFerramenta[],
  ): MensagemTela => ({
    id: 'm',
    papel: 'assistente',
    segmentos: [],
    artefatos,
    ferramentas,
    plano: null,
    confirmacao: null,
    emCurso: false,
  });

  it('o tipo escolhido no seletor (ou o do artefato) vai na consulta', () => {
    expect(consultaDoCartao(evento(BARS, 'c1'), gastos, new Map(), 'radar')).toMatchObject({
      ferramenta: 'gastos_por_periodo',
      visual: 'radar',
    });
    const pizza = evento({ ...BARS, visual: 'pizza' }, 'c1');
    expect(consultaDoCartao(pizza, gastos)?.visual).toBe('pizza');
    expect(consultaDoCartao(evento(BARS, 'c1'), gastos)).not.toHaveProperty('visual');
    expect(
      entradaDaFixacao(
        { ferramenta: 'f', argumentos: {}, visual: 'donut' },
        { destino: 'd', novoNome: '', titulo: '' },
      ),
    ).toEqual({ ferramenta: 'f', argumentos: {}, visual: 'donut', dashboardId: 'd' });
  });

  it('montar_grafico fixa a consulta de origem, de qualquer resposta da conversa', () => {
    const fontes = fontesDaConversa([
      mensagem([evento(BARS, 'c1')], [gastos]),
      mensagem([evento({ ...BARS, visual: 'pizza' }, 'c2')], [montar('c1')]),
    ]);
    expect(fontes.get('c1')).toEqual({ chamada: gastos, kind: 'bars' });
    const cartao = evento({ ...BARS, visual: 'pizza' }, 'c2');
    expect(consultaDoCartao(cartao, montar('c1'), fontes)).toEqual({
      ferramenta: 'gastos_por_periodo',
      argumentos: { agrupar: 'filial' },
      titulo: 'Gasto por unidade',
      visual: 'pizza',
    });
    // montar_grafico de um montar_grafico também chega na origem
    const fontes2 = new Map([
      ...fontes,
      ['c3', { chamada: montar('c2', 'c3'), kind: 'bars' as const }],
    ]);
    expect(consultaDoCartao(cartao, montar('c2', 'c3'), fontes2)?.ferramenta).toBe(
      'gastos_por_periodo',
    );
  });

  it('sem a origem, ou origem de outro formato (tabela que virou barras): sem botão', () => {
    const cartao = evento(BARS, 'c2');
    expect(consultaDoCartao(cartao, montar('c9'))).toBeNull();
    const deTabela = fontesDaConversa([
      mensagem([evento(REPORT, 'c1')], [{ id: 'c1', nome: 'ranking_filiais', args: {} }]),
    ]);
    expect(consultaDoCartao(cartao, montar('c1'), deTabela)).toBeNull();
    // para o recorte e o "Abrir no painel", a origem vale em qualquer formato
    expect(chamadaDeOrigem(montar('c1'), deTabela)?.nome).toBe('ranking_filiais');
    expect(chamadaDeOrigem(montar('c1'), deTabela, 'bars')).toBeUndefined();
    const semChamada = new Map([['c1', { chamada: undefined, kind: 'bars' as const }]]);
    expect(consultaDoCartao(cartao, montar('c1'), semChamada)).toBeNull();
    // ciclo (fonte = ele mesmo) não trava
    const ciclo = new Map([['c2', { chamada: montar('c2'), kind: 'bars' as const }]]);
    expect(consultaDoCartao(cartao, montar('c2'), ciclo)).toBeNull();
  });
});
