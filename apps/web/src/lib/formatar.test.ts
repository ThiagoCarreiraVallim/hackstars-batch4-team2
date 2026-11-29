import { describe, expect, it } from 'vitest';
import {
  exibirCpf,
  formatarAno,
  formatarData,
  formatarDataCurta,
  formatarDataHora,
  formatarKm,
  formatarKmPorLitro,
  formatarMoeda,
  formatarNumero,
  formatarPercentual,
  formatarPlaca,
  tempoRelativo,
} from './formatar';

describe('formatar', () => {
  it('moeda, km e números no padrão pt-BR', () => {
    expect(formatarMoeda(1240)).toBe('R$ 1.240,00');
    expect(formatarKm(84312)).toBe('84.312 km');
    expect(formatarNumero(2914)).toBe('2.914');
    expect(formatarKmPorLitro(9.12)).toBe('9,1 km/L');
    expect(formatarPercentual(0.838)).toBe('84%');
  });

  it('datas no fuso de MT', () => {
    const d = new Date('2026-11-28T11:42:00Z'); // 07:42 em Cuiabá (UTC-4)
    expect(formatarData(d)).toBe('28/11/2026');
    expect(formatarDataCurta(d)).toBe('28/11');
    expect(formatarDataHora(d)).toBe('28/11 07:42');
  });

  it('tempo relativo', () => {
    const agora = new Date('2026-11-28T12:00:00Z');
    const antes = (ms: number) => new Date(agora.getTime() - ms);
    expect(tempoRelativo(antes(10_000), agora)).toBe('agora');
    expect(tempoRelativo(antes(12 * 60_000), agora)).toBe('há 12 min');
    expect(tempoRelativo(antes(2 * 3_600_000), agora)).toBe('há 2 h');
    expect(tempoRelativo(antes(26 * 3_600_000), agora)).toBe('há 1 dia');
    expect(tempoRelativo(antes(72 * 3_600_000), agora)).toBe('há 3 dias');
  });

  it('placa com hífen só na exibição', () => {
    expect(formatarPlaca('QBX4F21')).toBe('QBX-4F21');
    expect(formatarPlaca('X')).toBe('X');
  });

  it('ano e CPF ausentes (dados reais do Prime)', () => {
    expect(formatarAno(2024)).toBe('2024');
    expect(formatarAno(null)).toBe('ano não informado');
    expect(exibirCpf(null, true)).toBe('sem CPF');
    expect(exibirCpf('12345678909', false)).toBe('***.456.789-**');
    expect(exibirCpf('12345678909', true)).toBe('12345678909');
  });
});
