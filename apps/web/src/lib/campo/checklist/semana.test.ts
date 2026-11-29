import { describe, expect, it } from 'vitest';
import {
  obterSituacaoSemana,
  recusaPendente,
  restante,
  semanaDe,
  recusaSemanaSchema,
  semanaItemSchema,
  situacaoLocal,
  textoSituacao,
  type SituacaoSemana,
} from './semana';

// Cuiabá = UTC-4 (sem horário de verão). Quarta 25/11/2026 10:00 local = 14:00Z.
const QUARTA = new Date('2026-11-25T14:00:00Z');
const PRAZO = new Date('2026-11-27T21:00:00Z'); // sexta 27/11 17:00 em Cuiabá

const base = (s: Partial<SituacaoSemana>): SituacaoSemana => ({
  veiculoId: 'v1',
  placa: 'ABC1D23',
  modelo: 'Picape',
  usuarios: [],
  status: 'pendente',
  prazo: PRAZO,
  ultimoChecklistEm: null,
  aprovacaoAte: null,
  recusa: null,
  ...s,
});

describe('semanaDe', () => {
  it('segunda 00:00 e sexta 17:00 no fuso de Cuiabá', () => {
    const { inicio, prazo } = semanaDe(QUARTA);
    expect(inicio.toISOString()).toBe('2026-11-23T04:00:00.000Z');
    expect(prazo.toISOString()).toBe(PRAZO.toISOString());
    // domingo 23:30 local ainda é a semana anterior
    expect(semanaDe(new Date('2026-11-30T03:30:00Z')).inicio.toISOString()).toBe(
      '2026-11-23T04:00:00.000Z',
    );
    // segunda 00:30 local já é a nova semana
    expect(semanaDe(new Date('2026-11-30T04:30:00Z')).inicio.toISOString()).toBe(
      '2026-11-30T04:00:00.000Z',
    );
  });
});

describe('situacaoLocal (cópia do C2)', () => {
  it('entregue, pendente, vence_24h e bloqueado', () => {
    expect(situacaoLocal(new Date('2026-11-24T12:00:00Z'), QUARTA).status).toBe('entregue');
    expect(situacaoLocal(new Date('2026-11-20T12:00:00Z'), QUARTA).status).toBe('pendente');
    expect(situacaoLocal(null, new Date('2026-11-27T12:00:00Z')).status).toBe('vence_24h');
    expect(situacaoLocal(null, new Date('2026-11-27T22:00:00Z')).status).toBe('bloqueado');
  });
});

describe('textoSituacao', () => {
  it('pendente e vence_24h contam o tempo que falta', () => {
    expect(textoSituacao(base({}), QUARTA).texto).toBe('Entregue até sexta às 17h. Faltam 2d 7h.');
    const v = textoSituacao(base({ status: 'vence_24h' }), new Date('2026-11-27T12:00:00Z'));
    expect(v.badge).toBe('Vence em menos de 24 h');
    expect(v.texto).toContain('Faltam 9h 0min.');
    expect(v.texto).toContain('bloqueado automaticamente');
  });

  it('bloqueado, em aprovação e entregue com horas de Cuiabá', () => {
    const b = textoSituacao(base({ status: 'bloqueado' }), QUARTA);
    expect(b.texto).toContain('não foi entregue até sexta 27/11 17:00');
    expect(b.acao).toBe('Fazer checklist e liberar');
    const a = textoSituacao(
      base({
        status: 'em_aprovacao',
        ultimoChecklistEm: new Date('2026-11-28T12:05:00Z'),
        aprovacaoAte: new Date('2026-11-28T12:15:00Z'),
      }),
      QUARTA,
    );
    expect(a.texto).toContain('às 08:05');
    expect(a.texto).toContain('(até 08:15)');
    expect(a.acao).toBeNull();
    const e = textoSituacao(
      base({ status: 'entregue', ultimoChecklistEm: new Date('2026-11-24T11:30:00Z') }),
      QUARTA,
    );
    expect(e.texto).toBe(
      'Checklist desta semana entregue em 24/11 07:30. Próximo até sexta às 17h (04/12).',
    );
  });

  it('restante', () => {
    expect(restante(-5, 'dias')).toBe('0h');
    expect(restante(90 * 60_000, 'horas')).toBe('1h 30min');
  });
});

describe('obterSituacaoSemana', () => {
  const veiculo = { id: 'v1', placa: 'ABC1D23', modelo: null };
  it('usa o C2 quando existe', async () => {
    const s = await obterSituacaoSemana(
      {
        semana: async () => [
          {
            veiculo_id: 'v1',
            placa: 'ABC1D23',
            modelo: 'Picape',
            usuarios: [{ pessoa_id: 'p1', nome: 'Pessoa Simulada' }],
            status: 'bloqueado',
            prazo: PRAZO.toISOString(),
            ultimo_checklist_em: null,
            aprovacao_ate: null,
          },
        ],
        ultimoChecklistEm: async () => {
          throw new Error('não deveria chamar');
        },
      },
      veiculo,
      QUARTA,
    );
    expect(s).toMatchObject({ status: 'bloqueado', usuarios: [{ pessoaId: 'p1' }] });
  });

  it('404 do C2: calcula com o último checklist', async () => {
    const s = await obterSituacaoSemana(
      { semana: async () => null, ultimoChecklistEm: async () => new Date('2026-11-24T12:00:00Z') },
      veiculo,
      QUARTA,
    );
    expect(s).toMatchObject({ status: 'entregue', usuarios: [], placa: 'ABC1D23' });
  });

  it('schema rejeita status desconhecido', () => {
    expect(
      semanaItemSchema.safeParse({
        veiculo_id: 'v',
        placa: 'x',
        status: 'outro',
        prazo: '2026-01-01',
      }).success,
    ).toBe(false);
  });
});

describe('recusa da gestão (aditivo ao C2)', () => {
  it('snake_case vira camelCase; ausente ou null = null', () => {
    expect(
      recusaSemanaSchema.parse({
        checklist_id: 'ck1',
        motivo: 'Fotos borradas',
        recusado_em: '2026-11-25T14:00:00Z',
      }),
    ).toEqual({ checklistId: 'ck1', motivo: 'Fotos borradas', recusadoEm: QUARTA });
    expect(recusaSemanaSchema.parse(undefined)).toBeNull();
    expect(recusaSemanaSchema.parse(null)).toBeNull();
  });

  it('pendência só enquanto a semana não está entregue', () => {
    const recusa = { checklistId: 'ck1', motivo: 'Fotos borradas', recusadoEm: QUARTA };
    expect(recusaPendente({ status: 'pendente', recusa })).toBe(recusa);
    expect(recusaPendente({ status: 'bloqueado', recusa })).toBe(recusa);
    expect(recusaPendente({ status: 'entregue', recusa })).toBeNull();
    expect(recusaPendente({ status: 'pendente', recusa: null })).toBeNull();
  });
});
