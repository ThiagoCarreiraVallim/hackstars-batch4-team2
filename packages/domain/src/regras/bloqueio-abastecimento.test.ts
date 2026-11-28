import { describe, expect, it } from 'vitest';
import {
  checklistVencido,
  decidirBloqueioAbastecimento,
  estadoBloqueioCartao,
  limiteChecklist,
} from './bloqueio-abastecimento';

const dia = (iso: string) => new Date(`${iso}T12:00:00.000Z`);

describe('F04 · bloqueio de abastecimento por checklist', () => {
  it('limite = último checklist + 7 dias + tolerância', () => {
    expect(limiteChecklist(dia('2026-01-01')).toISOString()).toBe('2026-01-08T12:00:00.000Z');
    expect(
      limiteChecklist(dia('2026-01-01'), {
        periodicidadeDias: 7,
        toleranciaHoras: 12,
      }).toISOString(),
    ).toBe('2026-01-09T00:00:00.000Z');
  });

  it('considera vencido sem checklist ou após o limite', () => {
    expect(checklistVencido(null, dia('2026-01-01'))).toBe(true);
    expect(checklistVencido(dia('2026-01-01'), dia('2026-01-08'))).toBe(false);
    expect(checklistVencido(dia('2026-01-01'), dia('2026-01-09'))).toBe(true);
  });

  it('bloqueia veículo livre com checklist vencido', () => {
    const decisao = decidirBloqueioAbastecimento({
      ultimoChecklistEm: dia('2026-01-01'),
      agora: dia('2026-01-10'),
      estado: 'livre',
    });
    expect(decisao).toMatchObject({ acao: 'bloquear', venceuEm: dia('2026-01-08') });
  });

  it('bloqueia veículo sem nenhum checklist', () => {
    const decisao = decidirBloqueioAbastecimento({
      ultimoChecklistEm: null,
      agora: dia('2026-01-10'),
      estado: 'livre',
    });
    expect(decisao).toMatchObject({
      acao: 'bloquear',
      motivo: 'Veículo sem checklist registrado.',
    });
  });

  it('libera bloqueio de checklist quando o checklist fica em dia', () => {
    const decisao = decidirBloqueioAbastecimento({
      ultimoChecklistEm: dia('2026-01-10'),
      agora: dia('2026-01-10'),
      estado: 'bloqueado_checklist',
    });
    expect(decisao.acao).toBe('liberar');
  });

  it('não mexe em bloqueio de outro motivo', () => {
    const decisao = decidirBloqueioAbastecimento({
      ultimoChecklistEm: dia('2026-01-10'),
      agora: dia('2026-01-10'),
      estado: 'bloqueado_outro_motivo',
    });
    expect(decisao.acao).toBe('nenhuma');
  });

  it('não repete ação já aplicada', () => {
    expect(
      decidirBloqueioAbastecimento({
        ultimoChecklistEm: dia('2026-01-01'),
        agora: dia('2026-01-10'),
        estado: 'bloqueado_checklist',
      }).acao,
    ).toBe('nenhuma');
    expect(
      decidirBloqueioAbastecimento({
        ultimoChecklistEm: dia('2026-01-09'),
        agora: dia('2026-01-10'),
        estado: 'livre',
      }).acao,
    ).toBe('nenhuma');
  });
});

describe('estadoBloqueioCartao', () => {
  it('liberado, bloqueado por checklist e por outro motivo', () => {
    expect(estadoBloqueioCartao({ status: 'liberado', motivo: null })).toBe('livre');
    expect(estadoBloqueioCartao({ status: 'bloqueado', motivo: 'checklist semanal vencido' })).toBe(
      'bloqueado_checklist',
    );
    expect(estadoBloqueioCartao({ status: 'bloqueado', motivo: '[checklist] vencido' })).toBe(
      'bloqueado_checklist',
    );
    expect(estadoBloqueioCartao({ status: 'bloqueado', motivo: 'multa' })).toBe(
      'bloqueado_outro_motivo',
    );
    expect(estadoBloqueioCartao({ status: 'bloqueado', motivo: null })).toBe(
      'bloqueado_outro_motivo',
    );
  });
});
