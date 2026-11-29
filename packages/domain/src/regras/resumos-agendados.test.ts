import { describe, expect, it } from 'vitest';
import {
  AGENDA_PADRAO_RESUMO,
  JANELA_ENVIO_RESUMO_MS,
  descreverAgendaResumo,
  idEventoResumo,
  periodoDoResumo,
  problemaNaAgendaResumo,
  resumoDevido,
  tiposResumoDoPapel,
  ultimoAgendamentoResumo,
  type AgendaResumo,
} from './resumos-agendados';

/** Hora de Cuiabá (UTC-4) como Date. */
const mt = (iso: string) => new Date(`${iso}-04:00`);

const semanal: AgendaResumo = { tipo: 'semanal_filial', horario: '08:00', dia: 1 };
const mensal: AgendaResumo = { tipo: 'mensal_diretoria', horario: '08:00', dia: 1 };
const diario: AgendaResumo = { tipo: 'diario_bloqueios', horario: '07:00', dia: null };

describe('ultimoAgendamentoResumo', () => {
  it('semanal: a segunda 8h desta semana, ou a da semana anterior antes da hora', () => {
    // 2026-11-23 é segunda
    expect(ultimoAgendamentoResumo(semanal, mt('2026-11-23T08:00:00'))).toEqual(
      mt('2026-11-23T08:00:00'),
    );
    expect(ultimoAgendamentoResumo(semanal, mt('2026-11-23T07:59:00'))).toEqual(
      mt('2026-11-16T08:00:00'),
    );
    expect(ultimoAgendamentoResumo(semanal, mt('2026-11-28T15:00:00'))).toEqual(
      mt('2026-11-23T08:00:00'),
    );
  });

  it('semanal no domingo: o domingo passado quando hoje é segunda', () => {
    const domingo: AgendaResumo = { tipo: 'semanal_filial', horario: '18:30', dia: 7 };
    expect(ultimoAgendamentoResumo(domingo, mt('2026-11-23T10:00:00'))).toEqual(
      mt('2026-11-22T18:30:00'),
    );
  });

  it('semanal: o relógio é o de Cuiabá, não o UTC', () => {
    // segunda 01:00 UTC = domingo 21:00 em Cuiabá
    expect(ultimoAgendamentoResumo(semanal, new Date('2026-11-23T01:00:00Z'))).toEqual(
      mt('2026-11-16T08:00:00'),
    );
  });

  it('mensal: o dia 1 deste mês ou do mês anterior, virando o ano', () => {
    expect(ultimoAgendamentoResumo(mensal, mt('2026-12-01T09:00:00'))).toEqual(
      mt('2026-12-01T08:00:00'),
    );
    expect(ultimoAgendamentoResumo(mensal, mt('2027-01-01T07:00:00'))).toEqual(
      mt('2026-12-01T08:00:00'),
    );
  });

  it('diário: hoje na hora, ou ontem antes dela', () => {
    expect(ultimoAgendamentoResumo(diario, mt('2026-11-28T07:30:00'))).toEqual(
      mt('2026-11-28T07:00:00'),
    );
    expect(ultimoAgendamentoResumo(diario, mt('2026-11-28T06:59:00'))).toEqual(
      mt('2026-11-27T07:00:00'),
    );
  });
});

describe('resumoDevido (relógio fixo)', () => {
  const agora = mt('2026-11-23T08:01:00');

  it('sai na hora marcada quando nunca saiu', () => {
    expect(resumoDevido({ ...semanal, ultimoEnvioEm: null }, agora)).toEqual(
      mt('2026-11-23T08:00:00'),
    );
  });

  it('não sai de novo no mesmo período (idempotente)', () => {
    const enviado = { ...semanal, ultimoEnvioEm: mt('2026-11-23T08:00:30') };
    expect(resumoDevido(enviado, agora)).toBeNull();
    expect(resumoDevido(enviado, mt('2026-11-23T10:59:00'))).toBeNull();
    // na semana seguinte volta a sair
    expect(resumoDevido(enviado, mt('2026-11-30T08:00:00'))).toEqual(mt('2026-11-30T08:00:00'));
  });

  it('sai se o último envio foi de um período anterior', () => {
    const antigo = { ...semanal, ultimoEnvioEm: mt('2026-11-16T08:00:10') };
    expect(resumoDevido(antigo, agora)).toEqual(mt('2026-11-23T08:00:00'));
  });

  it('fora da janela não sai (quem assina na quarta espera a próxima segunda)', () => {
    const quarta = mt('2026-11-25T10:00:00');
    expect(resumoDevido({ ...semanal, ultimoEnvioEm: null }, quarta)).toBeNull();
    const fimDaJanela = new Date(mt('2026-11-23T08:00:00').getTime() + JANELA_ENVIO_RESUMO_MS);
    expect(resumoDevido({ ...semanal, ultimoEnvioEm: null }, fimDaJanela)).toBeNull();
  });

  it('janela configurável', () => {
    expect(
      resumoDevido({ ...diario, ultimoEnvioEm: null }, mt('2026-11-28T07:05:00'), 60_000),
    ).toBeNull();
  });
});

describe('periodoDoResumo', () => {
  it('semanal: segunda a domingo da semana passada contra a anterior', () => {
    expect(periodoDoResumo('semanal_filial', mt('2026-11-23T08:00:00'))).toEqual({
      periodo: { de: '2026-11-16', ate: '2026-11-22' },
      anterior: { de: '2026-11-09', ate: '2026-11-15' },
      referencia: '2026-11-23',
    });
  });

  it('mensal: o mês anterior contra o antes dele, virando o ano', () => {
    expect(periodoDoResumo('mensal_diretoria', mt('2027-01-01T08:00:00'))).toEqual({
      periodo: { de: '2026-12-01', ate: '2026-12-31' },
      anterior: { de: '2026-11-01', ate: '2026-11-30' },
      referencia: '2027-01-01',
    });
    expect(periodoDoResumo('mensal_diretoria', mt('2026-03-01T08:00:00')).periodo).toEqual({
      de: '2026-02-01',
      ate: '2026-02-28',
    });
  });

  it('diário: o dia anterior, sem comparação', () => {
    expect(periodoDoResumo('diario_bloqueios', mt('2026-12-01T07:00:00'))).toEqual({
      periodo: { de: '2026-11-30', ate: '2026-11-30' },
      anterior: null,
      referencia: '2026-12-01',
    });
  });
});

describe('agenda', () => {
  it('padrões valem', () => {
    for (const [tipo, agenda] of Object.entries(AGENDA_PADRAO_RESUMO)) {
      expect(problemaNaAgendaResumo({ tipo, ...agenda } as AgendaResumo)).toBeNull();
    }
  });

  it('recusa horário, dia da semana e dia do mês inválidos', () => {
    expect(problemaNaAgendaResumo({ ...semanal, horario: '24:00' })).toMatch(/Horário/);
    expect(problemaNaAgendaResumo({ ...semanal, horario: '8:00' })).toMatch(/Horário/);
    expect(problemaNaAgendaResumo({ ...semanal, dia: 0 })).toMatch(/semana/);
    expect(problemaNaAgendaResumo({ ...semanal, dia: null })).toMatch(/semana/);
    expect(problemaNaAgendaResumo({ ...mensal, dia: 29 })).toMatch(/mês/);
    expect(problemaNaAgendaResumo({ ...mensal, dia: 1.5 })).toMatch(/mês/);
    expect(problemaNaAgendaResumo({ ...diario, dia: 1 })).toMatch(/diário/);
  });

  it('descreve a agenda em pt-BR', () => {
    expect(descreverAgendaResumo(semanal)).toBe('Toda segunda às 08:00');
    expect(descreverAgendaResumo({ ...semanal, dia: 6 })).toBe('Todo sábado às 08:00');
    expect(descreverAgendaResumo(mensal)).toBe('Todo dia 1 às 08:00');
    expect(descreverAgendaResumo(diario)).toBe('Todo dia às 07:00');
  });

  it('tipos por papel', () => {
    expect(tiposResumoDoPapel(['gestor_filial'])).toEqual(['semanal_filial', 'diario_bloqueios']);
    expect(tiposResumoDoPapel(['diretoria'])).toEqual(['mensal_diretoria']);
    expect(tiposResumoDoPapel(['gestao_frota'])).toEqual([
      'semanal_filial',
      'mensal_diretoria',
      'diario_bloqueios',
    ]);
    expect(tiposResumoDoPapel(['condutor'])).toEqual([]);
  });

  it('id do evento', () => {
    expect(idEventoResumo('semanal_filial', 'u1', '2026-11-23')).toBe(
      'resumo:semanal_filial:u1:2026-11-23',
    );
  });
});
