import { describe, expect, it } from 'vitest';
import {
  cnhVencida,
  dataParaMesAno,
  lerCelulares,
  lerPlaca,
  mesAnoParaData,
  pendenciasPessoa,
} from './cadastro';

describe('mesAnoParaData', () => {
  it('vira o último dia do mês', () => {
    expect(mesAnoParaData('03/2028')?.toISOString()).toBe('2028-03-31T00:00:00.000Z');
    expect(mesAnoParaData('2/2024')?.toISOString()).toBe('2024-02-29T00:00:00.000Z');
  });

  it('recusa fora do formato', () => {
    expect(mesAnoParaData('13/2028')).toBeNull();
    expect(mesAnoParaData('00/2028')).toBeNull();
    expect(mesAnoParaData('2028-03')).toBeNull();
    expect(mesAnoParaData('03/1800')).toBeNull();
  });

  it('volta para mm/aaaa', () => {
    expect(dataParaMesAno(new Date('2028-03-31T00:00:00Z'))).toBe('03/2028');
  });
});

describe('cnhVencida', () => {
  const agora = new Date('2026-11-29T12:00:00Z');
  it('vale até o fim do dia da validade', () => {
    expect(cnhVencida(new Date('2026-11-29T00:00:00Z'), agora)).toBe(false);
    expect(cnhVencida(new Date('2026-11-28T00:00:00Z'), agora)).toBe(true);
  });
  it('sem validade não é vencida', () => {
    expect(cnhVencida(null, agora)).toBe(false);
  });
});

describe('lerCelulares', () => {
  it('normaliza, separa por ; e tira repetidos', () => {
    expect(lerCelulares('(65) 99999-0001; 65 98888 0002 ;; +55 65 99999-0001')).toEqual({
      ok: true,
      telefones: ['+5565999990001', '+5565988880002'],
    });
  });

  it('vazio = lista vazia', () => {
    expect(lerCelulares(' ; ')).toEqual({ ok: true, telefones: [] });
  });

  it('número sem DDD é inválido', () => {
    expect(lerCelulares('99999-0001')).toEqual({
      ok: false,
      invalido: '99999-0001',
      mensagem: 'Celular inválido: 99999-0001. Use DDD + número.',
    });
    expect(lerCelulares('(65) 99999-0001; abc').ok).toBe(false);
  });
});

describe('lerPlaca', () => {
  it('aceita os dois formatos e normaliza', () => {
    expect(lerPlaca('abc-1d23')).toEqual({ ok: true, placa: 'ABC1D23' });
    expect(lerPlaca('ABC-1234')).toEqual({ ok: true, placa: 'ABC1234' });
  });
  it('recusa o resto', () => {
    expect(lerPlaca('AB-12')).toEqual({
      ok: false,
      mensagem: 'Placa inválida. Use ABC-1D23 ou ABC-1234.',
    });
  });
});

describe('pendenciasPessoa', () => {
  const agora = new Date('2026-11-29T12:00:00Z');
  it('sem celular só para operação ativa', () => {
    const base = { ativo: true, papel: 'condutor', telefones: [], cnhValidade: null };
    expect(pendenciasPessoa(base, agora)).toEqual({ semCelular: true, cnhVencida: false });
    expect(pendenciasPessoa({ ...base, ativo: false }, agora).semCelular).toBe(false);
    expect(pendenciasPessoa({ ...base, papel: 'gestor_filial' }, agora).semCelular).toBe(false);
    expect(pendenciasPessoa({ ...base, telefones: ['+5565999990001'] }, agora).semCelular).toBe(
      false,
    );
  });
  it('CNH vencida', () => {
    expect(
      pendenciasPessoa(
        { ativo: true, papel: 'condutor', telefones: [], cnhValidade: new Date('2026-01-31') },
        agora,
      ).cnhVencida,
    ).toBe(true);
  });
});
