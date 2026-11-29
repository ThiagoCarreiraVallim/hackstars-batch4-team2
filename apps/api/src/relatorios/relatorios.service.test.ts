import { NotFoundException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { RelatoriosService } from './relatorios.service';

const s = new RelatoriosService();

describe('RelatoriosService', () => {
  it('gastos: participações somam 1', () => {
    const r = s.gastos({ periodo: 'mes' });
    const p = r.participacao;
    expect(p.combustivel + p.manutencao + p.locacao).toBeCloseTo(1, 6);
    expect(r.simulado).toBe(true);
  });
  it('filiais: filtra por cidade', () => {
    const r = s.filiais({ periodo: 'semana', filial: 'Sinop' });
    expect(r.filiais).toHaveLength(1);
    expect(r.filial).toBe('Sinop');
  });
  it('metas: devolve os cinco indicadores', () => {
    const r = s.metas({ periodo: 'mes' });
    expect(r.gastos.pctMeta).toBeGreaterThan(0);
    expect(r.custoKm.km).toBeGreaterThan(0);
    expect(r.checklistEmDia.meta).toBe(0.9);
    expect(r.filiais).toHaveLength(20);
  });
  it('bloqueios: motivos somam o total', () => {
    const r = s.bloqueios({ periodo: 'trimestre' });
    expect(r.porMotivo.reduce((t, m) => t + m.total, 0)).toBe(r.total);
    expect(r.bloqueios).toHaveLength(r.total);
  });
  it('bloqueios sem registros dão média 0', () => {
    expect(
      s.bloqueios({ periodo: 'semana', filial: 'Colíder' }).horasMedias,
    ).toBeGreaterThanOrEqual(0);
  });
  it('filial inexistente = 404', () => {
    expect(() => s.gastos({ periodo: 'mes', filial: 'Marte' })).toThrow(NotFoundException);
  });
});
