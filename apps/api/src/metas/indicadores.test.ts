import { describe, expect, it } from 'vitest';
import { checklistsPorVeiculo, inicioLeituraEntregas, somarChecklists } from './indicadores';

describe('checklists por veículo', () => {
  const periodo = {
    inicio: new Date('2026-11-01T04:00:00Z'),
    fim: new Date('2026-12-01T04:00:00Z'),
    agora: new Date('2026-12-05T12:00:00Z'),
  };

  it('veículo-semanas em dia por veículo e a soma', () => {
    const mapa = checklistsPorVeiculo(
      ['a', 'b'],
      [
        { veiculoId: 'a', em: new Date('2026-11-02T12:00:00Z') },
        { veiculoId: 'a', em: new Date('2026-11-09T12:00:00Z') },
      ],
      periodo,
    );
    expect(mapa.get('a')).toEqual({ emDia: 2, total: 4 });
    expect(mapa.get('b')).toEqual({ emDia: 0, total: 4 });
    expect(somarChecklists(mapa, ['a', 'b', 'x'])).toEqual({ emDia: 2, total: 8 });
  });

  it('lê as entregas desde uma semana antes', () => {
    expect(inicioLeituraEntregas(periodo.inicio)).toEqual(new Date('2026-10-25T04:00:00Z'));
  });
});
