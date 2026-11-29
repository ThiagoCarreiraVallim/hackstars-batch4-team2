import { describe, expect, it } from 'vitest';
import {
  calcularIndicadores,
  chamadoNoPrazo,
  inicioPeriodoChamados,
  pct,
  prazoDoChamado,
  veiculosEmDia,
  type ChamadoIndicador,
  type ChecklistIndicador,
} from './indicadores';

// quarta-feira 25/11/2026 12:00 em Cuiabá: o último prazo vencido foi sexta 20/11 17:00
const AGORA = new Date('2026-11-25T16:00:00Z');
const NA_SEMANA_PASSADA = new Date('2026-11-18T14:00:00Z');
const HA_UM_MES = new Date('2026-10-20T14:00:00Z');

const checklist = (c: Partial<ChecklistIndicador> & { veiculoId: string }): ChecklistIndicador => ({
  criadoEm: NA_SEMANA_PASSADA,
  prazoSituacao: 'no_prazo',
  aprovacaoAte: null,
  simulado: true,
  ...c,
});

const chamado = (c: Partial<ChamadoIndicador>): ChamadoIndicador => ({
  status: 'aberto',
  responsavel: null,
  abertoEm: new Date('2026-11-24T12:00:00Z'),
  prazoEm: null,
  slaHoras: 24,
  resolvidoEm: null,
  simulado: true,
  ...c,
});

describe('veiculosEmDia (status C2 diferente de bloqueado)', () => {
  it('entregue na semana do último prazo, em aprovação e sem entrega', () => {
    const veiculos = ['v1', 'v2', 'v3', 'v4'].map((id) => ({ id, simulado: true }));
    const checklists = [
      checklist({ veiculoId: 'v1' }),
      checklist({
        veiculoId: 'v2',
        prazoSituacao: 'em_aprovacao',
        criadoEm: new Date('2026-11-25T15:55:00Z'),
        aprovacaoAte: new Date('2026-11-25T16:05:00Z'),
      }),
      checklist({ veiculoId: 'v3', criadoEm: HA_UM_MES }),
    ];
    expect(veiculosEmDia(veiculos, checklists, AGORA)).toBe(2);
    // política começando depois do último prazo: ninguém bloqueia ainda
    expect(veiculosEmDia(veiculos, checklists, AGORA, new Date('2026-11-23T04:00:00Z'))).toBe(4);
  });

  it('checklist recusado pela gestão não conta como entrega', () => {
    const veiculos = [{ id: 'v1', simulado: true }];
    const recusado = [checklist({ veiculoId: 'v1', prazoSituacao: 'recusado' })];
    expect(veiculosEmDia(veiculos, recusado, AGORA)).toBe(0);
    expect(veiculosEmDia(veiculos, [...recusado, checklist({ veiculoId: 'v1' })], AGORA)).toBe(1);
  });
});

describe('chamados', () => {
  it('prazo da categoria (prazoEm) ou SLA em horas', () => {
    expect(prazoDoChamado(chamado({ prazoEm: new Date('2026-11-30T00:00:00Z') }))).toEqual(
      new Date('2026-11-30T00:00:00Z'),
    );
    expect(prazoDoChamado(chamado({}))).toEqual(new Date('2026-11-25T12:00:00Z'));
  });

  it('no prazo: resolvido até o prazo ou aberto ainda dentro dele', () => {
    const prazo = { prazoEm: new Date('2026-11-26T12:00:00Z') };
    expect(chamadoNoPrazo(chamado(prazo), AGORA)).toBe(true);
    expect(chamadoNoPrazo(chamado({}), AGORA)).toBe(false);
    expect(
      chamadoNoPrazo(
        chamado({ status: 'resolvido', resolvidoEm: new Date('2026-11-25T11:00:00Z') }),
        AGORA,
      ),
    ).toBe(true);
    expect(chamadoNoPrazo(chamado({ status: 'resolvido' }), AGORA)).toBe(false);
  });

  it('pct arredonda e é null sem total', () => {
    expect(pct(2, 3)).toBe(67);
    expect(pct(0, 0)).toBeNull();
    expect(inicioPeriodoChamados(AGORA)).toEqual(new Date('2026-10-26T16:00:00Z'));
  });
});

describe('calcularIndicadores', () => {
  it('fixture: checklists em dia, responsável e prazo (cancelado não conta)', () => {
    const r = calcularIndicadores({
      veiculos: [
        { id: 'v1', simulado: true },
        { id: 'v2', simulado: true },
      ],
      checklists: [checklist({ veiculoId: 'v1' })],
      chamados: [
        chamado({ responsavel: 'Oficina interna', prazoEm: new Date('2026-11-27T00:00:00Z') }),
        chamado({ responsavel: '  ' }),
        chamado({
          status: 'resolvido',
          responsavel: 'Borracharia',
          resolvidoEm: new Date('2026-11-24T20:00:00Z'),
        }),
        chamado({ status: 'cancelado', responsavel: 'Gestor de frota' }),
      ],
      agora: AGORA,
    });
    expect(r).toEqual({
      checklistsEmDia: { emDia: 1, total: 2, pct: 50 },
      chamadosComResponsavel: { comResponsavel: 2, total: 3, pct: 67 },
      chamadosNoPrazo: { noPrazo: 2, total: 3, pct: 67 },
      periodoChamados: { de: new Date('2026-10-26T16:00:00Z'), ate: AGORA },
      atualizadoEm: AGORA,
      simulado: true,
    });
  });

  it('simulado só quando todas as linhas são do seed; vazio não é simulado', () => {
    const base = { checklists: [], chamados: [], agora: AGORA };
    expect(
      calcularIndicadores({ ...base, veiculos: [{ id: 'v1', simulado: false }] }).simulado,
    ).toBe(false);
    const vazio = calcularIndicadores({ ...base, veiculos: [] });
    expect(vazio.simulado).toBe(false);
    expect(vazio.checklistsEmDia).toEqual({ emDia: 0, total: 0, pct: null });
  });
});
