import { describe, expect, it } from 'vitest';
import { METRIC } from '../assistente/__fixtures__/chat';
import {
  DADOS,
  DASHBOARD,
  UUID_W1,
  UUID_W2,
  W_BLOQUEIOS,
  W_GASTO,
} from './__fixtures__/dashboards';
import {
  chamadaDoWidget,
  comPosicoes,
  estadoDoWidget,
  layoutDaGrade,
  ordemNoCelular,
  posicoesAlteradas,
} from './grade';

describe('grade', () => {
  it('layout do react-grid-layout a partir das posições salvas', () => {
    expect(layoutDaGrade([W_GASTO])).toEqual([
      { i: UUID_W1, x: 0, y: 0, w: 3, h: 4, minW: 2, minH: 2, maxH: 24 },
    ]);
  });

  it('só o que saiu do lugar, dentro das 12 colunas', () => {
    const widgets = [W_GASTO, W_BLOQUEIOS];
    expect(posicoesAlteradas(widgets, layoutDaGrade(widgets))).toEqual([]);
    expect(
      posicoesAlteradas(widgets, [
        { i: UUID_W1, x: 0, y: 0, w: 3, h: 4 },
        { i: UUID_W2, x: 10, y: 2, w: 6, h: 5 },
        { i: 'sumiu', x: 0, y: 0, w: 1, h: 1 },
      ]),
    ).toEqual([{ id: UUID_W2, posicao: { x: 6, y: 2, w: 6, h: 5 } }]);
  });

  it('aplica as posições novas sem mexer no resto', () => {
    const r = comPosicoes(
      [W_GASTO, W_BLOQUEIOS],
      [{ id: UUID_W2, posicao: { x: 0, y: 4, w: 12, h: 6 } }],
    );
    expect(r[0]).toBe(W_GASTO);
    expect(r[1]!.posicao).toEqual({ x: 0, y: 4, w: 12, h: 6 });
  });

  it('no celular: de cima para baixo', () => {
    const embaixo = { ...W_GASTO, id: 'b', posicao: { x: 0, y: 20, w: 3, h: 4 } };
    expect(ordemNoCelular([embaixo, W_BLOQUEIOS, W_GASTO]).map((w) => w.id)).toEqual([
      UUID_W1,
      UUID_W2,
      'b',
    ]);
  });

  it('a chamada do widget é a consulta salva (snake_case)', () => {
    expect(chamadaDoWidget(W_GASTO)).toEqual({
      id: UUID_W1,
      nome: 'economia_combustivel',
      args: { de: '2026-10', ate: '2026-10' },
    });
  });
});

describe('estadoDoWidget', () => {
  it('o tipo salvo no widget vai para o artefato de bars/series (#134)', () => {
    const [, bloqueios] = DASHBOARD.widgets;
    const e = estadoDoWidget(bloqueios!, DADOS);
    expect(e).toMatchObject({ tipo: 'ok', artefato: { kind: 'bars', visual: 'donut' } });
    const semTipo = estadoDoWidget({ ...bloqueios!, visual: null }, DADOS);
    expect(semTipo.tipo === 'ok' && 'visual' in semTipo.artefato).toBe(false);
  });

  it('artefato de agora com o título do widget; erro com texto para pessoas; sem dado', () => {
    const [gasto, , ranking] = DASHBOARD.widgets;
    expect(estadoDoWidget(gasto!, DADOS)).toEqual({
      tipo: 'ok',
      artefato: { ...METRIC, title: 'Diesel do mês', toolCallId: UUID_W1 },
    });
    expect(estadoDoWidget(ranking!, DADOS)).toEqual({
      tipo: 'erro',
      mensagem: 'Seu perfil não vê esta consulta.',
    });
    expect(
      estadoDoWidget(gasto!, [
        {
          id: UUID_W1,
          ok: false,
          erro: { categoria: 'INVALID_INPUT', mensagem: 'filial_id: id inválido' },
        },
      ]),
    ).toEqual({ tipo: 'erro', mensagem: 'filial_id: id inválido' });
    expect(estadoDoWidget(gasto!, null)).toEqual({ tipo: 'sem-dados' });
    expect(estadoDoWidget(gasto!, [])).toEqual({ tipo: 'sem-dados' });
  });
});
