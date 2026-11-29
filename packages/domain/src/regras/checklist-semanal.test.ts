import { describe, expect, it } from 'vitest';
import {
  APROVACAO_AUTOMATICA_MIN,
  checklistsParaAprovarAutomatico,
  decidirRecebimento,
  inicioDaSemana,
  motivoBloqueioChecklist,
  prazoDaSemana,
  situacaoChecklistSemanal,
  ultimoPrazoVencido,
} from './checklist-semanal';

/** Relógio de Cuiabá (UTC-4). Semana de teste: segunda 30/11/2026 a domingo 06/12/2026. */
const mt = (local: string) => new Date(`${local}:00-04:00`);
const SEGUNDA = mt('2026-11-30T00:00');
const PRAZO = mt('2026-12-04T17:00');
const PRAZO_ANTERIOR = mt('2026-11-27T17:00');
/** Entrega na semana anterior: deixa o último prazo vencido em dia. */
const SEMANA_PASSADA = mt('2026-11-25T09:00');

describe('F04 · checklist semanal: semana e prazo', () => {
  it('semana começa segunda 00:00 em Cuiabá e o prazo é sexta 17:00', () => {
    expect(inicioDaSemana(SEGUNDA)).toEqual(SEGUNDA);
    expect(inicioDaSemana(mt('2026-12-06T23:59'))).toEqual(SEGUNDA);
    // domingo 23:30 em Cuiabá já é segunda em UTC, mas a semana é a de Cuiabá
    expect(inicioDaSemana(new Date('2026-11-30T03:30:00Z'))).toEqual(mt('2026-11-23T00:00'));
    expect(prazoDaSemana(mt('2026-12-01T10:00'))).toEqual(PRAZO);
    expect(PRAZO.toISOString()).toBe('2026-12-04T21:00:00.000Z');
  });

  it('último prazo vencido: o desta semana a partir de sexta 17:00, senão o anterior', () => {
    expect(ultimoPrazoVencido(mt('2026-12-04T16:59'))).toEqual(PRAZO_ANTERIOR);
    expect(ultimoPrazoVencido(PRAZO)).toEqual(PRAZO);
    expect(ultimoPrazoVencido(mt('2026-12-06T12:00'))).toEqual(PRAZO);
  });

  it('motivo do bloqueio com dia, data e hora de Cuiabá', () => {
    expect(motivoBloqueioChecklist(PRAZO)).toBe(
      'Checklist semanal não entregue até sexta, 04/12 às 17:00',
    );
  });
});

describe('F04 · situacaoChecklistSemanal', () => {
  const situacao = (agora: Date, entreguesEm: Date[] = [SEMANA_PASSADA]) =>
    situacaoChecklistSemanal({ entreguesEm, agora });

  it('segunda 00:00 com a semana anterior em dia: pendente', () => {
    expect(situacao(SEGUNDA)).toEqual({
      status: 'pendente',
      prazo: PRAZO,
      ultimoEm: SEMANA_PASSADA,
    });
  });

  it('quinta 16:59 pendente; quinta 17:00 e sexta 16:59 vence_24h', () => {
    expect(situacao(mt('2026-12-03T16:59')).status).toBe('pendente');
    expect(situacao(mt('2026-12-03T17:00')).status).toBe('vence_24h');
    expect(situacao(mt('2026-12-04T16:59'))).toMatchObject({ status: 'vence_24h', prazo: PRAZO });
  });

  it('sexta 17:00 sem entrega: bloqueado, com o prazo que venceu', () => {
    expect(situacao(PRAZO)).toEqual({
      status: 'bloqueado',
      prazo: PRAZO,
      ultimoEm: SEMANA_PASSADA,
    });
  });

  it('entrega no sábado: em aprovação por 10 min, depois entregue (sem rodar job)', () => {
    const sabado = mt('2026-12-05T10:00');
    const pendente = { enviadoEm: sabado, aprovacaoAte: mt('2026-12-05T10:10') };
    const emAprovacao = situacaoChecklistSemanal({
      entreguesEm: [SEMANA_PASSADA],
      pendente,
      agora: mt('2026-12-05T10:05'),
    });
    expect(emAprovacao).toEqual({
      status: 'em_aprovacao',
      prazo: PRAZO,
      aprovacaoAte: pendente.aprovacaoAte,
      ultimoEm: sabado,
    });
    const aprovado = situacaoChecklistSemanal({
      entreguesEm: [SEMANA_PASSADA],
      pendente,
      agora: mt('2026-12-05T10:10'),
    });
    expect(aprovado).toEqual({ status: 'entregue', prazo: PRAZO, ultimoEm: sabado });

    // segunda seguinte: a entrega de sábado cobre o prazo vencido, a nova semana está pendente
    expect(situacao(mt('2026-12-07T08:00'), [SEMANA_PASSADA, sabado])).toEqual({
      status: 'pendente',
      prazo: mt('2026-12-11T17:00'),
      ultimoEm: sabado,
    });
  });

  it('semana anterior não entregue e agora quarta: bloqueado pelo prazo anterior', () => {
    expect(situacao(mt('2026-12-02T10:00'), [mt('2026-11-18T09:00')])).toMatchObject({
      status: 'bloqueado',
      prazo: PRAZO_ANTERIOR,
    });
    expect(situacao(mt('2026-12-02T10:00'), []).status).toBe('bloqueado');
    expect(situacao(mt('2026-12-02T10:00'), []).ultimoEm).toBeUndefined();
  });

  it('entrega na terça: entregue até domingo', () => {
    const terca = mt('2026-12-01T09:00');
    for (const agora of [terca, PRAZO, mt('2026-12-06T23:59')]) {
      expect(situacao(agora, [SEMANA_PASSADA, terca])).toMatchObject({
        status: 'entregue',
        prazo: PRAZO,
        ultimoEm: terca,
      });
    }
  });

  it('virada da política: prazo anterior ao início não bloqueia', () => {
    const quarta = mt('2026-12-02T10:00');
    expect(
      situacaoChecklistSemanal({ entreguesEm: [], agora: quarta, politicaInicio: SEGUNDA }).status,
    ).toBe('pendente');
    // a partir do primeiro prazo da política, bloqueia normalmente
    expect(
      situacaoChecklistSemanal({ entreguesEm: [], agora: PRAZO, politicaInicio: SEGUNDA }).status,
    ).toBe('bloqueado');
    // depois do prazo e sem contar para bloqueio, não vira vence_24h
    expect(
      situacaoChecklistSemanal({
        entreguesEm: [],
        agora: mt('2026-12-05T10:00'),
        politicaInicio: mt('2026-12-05T00:00'),
      }).status,
    ).toBe('pendente');
  });
});

describe('F04 · decidirRecebimento', () => {
  it('no prazo quando o veículo não está bloqueado', () => {
    expect(
      decidirRecebimento({ entreguesEm: [SEMANA_PASSADA], agora: mt('2026-12-01T09:00') }),
    ).toMatchObject({ prazoSituacao: 'no_prazo' });
  });

  it('em aprovação por 10 min quando o veículo já está bloqueado', () => {
    const agora = mt('2026-12-05T10:00');
    expect(decidirRecebimento({ entreguesEm: [SEMANA_PASSADA], agora })).toMatchObject({
      prazoSituacao: 'em_aprovacao',
      aprovacaoAte: new Date(agora.getTime() + APROVACAO_AUTOMATICA_MIN * 60_000),
    });
  });

  it('com um pendente em aprovação, o novo herda o mesmo aprovacaoAte', () => {
    const pendente = { enviadoEm: mt('2026-12-05T10:00'), aprovacaoAte: mt('2026-12-05T10:10') };
    expect(
      decidirRecebimento({ entreguesEm: [], pendente, agora: mt('2026-12-05T10:08') }),
    ).toMatchObject({ prazoSituacao: 'em_aprovacao', aprovacaoAte: pendente.aprovacaoAte });
    // pendente já vencido conta como entregue: o novo entra no prazo
    expect(
      decidirRecebimento({ entreguesEm: [], pendente, agora: mt('2026-12-05T10:30') }),
    ).toMatchObject({ prazoSituacao: 'no_prazo' });
  });
});

describe('F04 · checklistsParaAprovarAutomatico', () => {
  it('só os que chegaram no aprovacaoAte (limite exato incluso)', () => {
    const agora = mt('2026-12-05T10:10');
    const lista = [
      { id: 'a', aprovacaoAte: mt('2026-12-05T10:09') },
      { id: 'b', aprovacaoAte: agora },
      { id: 'c', aprovacaoAte: mt('2026-12-05T10:11') },
    ];
    expect(checklistsParaAprovarAutomatico(lista, agora).map((p) => p.id)).toEqual(['a', 'b']);
    expect(checklistsParaAprovarAutomatico([], agora)).toEqual([]);
  });
});
