import { describe, expect, it } from 'vitest';
import { MSG_TANQUE, lerCapacidade, lerRegras, lerSubunidade, lerTanques } from './formulario';

const REGRAS = {
  horaInicio: '05:00',
  horaFim: '21:00',
  intervalo: '120',
  maximoDia: '3',
  gasolinaMin: '9',
  gasolinaMax: '13',
  etanolMin: '',
  etanolMax: '',
  dieselMin: '5,5',
  dieselMax: '13',
};

describe('lerRegras', () => {
  it('monta o corpo snake_case; faixa em branco fica de fora; vírgula decimal', () => {
    expect(lerRegras(REGRAS)).toEqual({
      ok: true,
      valor: {
        hora_inicio: '05:00',
        hora_fim: '21:00',
        intervalo_minimo_min: 120,
        max_por_dia: 3,
        faixas_km_l: { gasolina: { min: 9, max: 13 }, diesel: { min: 5.5, max: 13 } },
      },
    });
  });

  it('erros por campo', () => {
    const r = lerRegras({
      ...REGRAS,
      horaFim: '25:00',
      intervalo: '1.5',
      maximoDia: '0',
      etanolMin: '8',
      gasolinaMin: '14',
    });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.erros).toMatchObject({
      horaFim: 'Use HH:MM (00:00 a 23:59).',
      intervalo: 'Use um número inteiro.',
      maximoDia: 'Entre 1 e 20 por dia.',
      etanol: 'Informe um número.',
      gasolina: 'O mínimo precisa ser menor que o máximo.',
    });
  });

  it('início depois do fim vira erro da janela', () => {
    const r = lerRegras({ ...REGRAS, horaInicio: '22:00' });
    expect(r).toEqual({ ok: false, erros: { janela: 'O início precisa ser antes do fim.' } });
  });
});

describe('lerTanques', () => {
  const atuais = [
    { id: 'a', capacidadeL: 55 },
    { id: 'b', capacidadeL: 80 },
  ];

  it('só devolve o que mudou', () => {
    expect(lerTanques({ 'tanque:a': '55', 'tanque:b': '75,5' }, atuais)).toEqual({
      ok: true,
      valor: [{ id: 'b', capacidade_l: 75.5 }],
    });
  });

  it('capacidade inválida ou em branco', () => {
    expect(lerTanques({ 'tanque:a': '0', 'tanque:b': '' }, atuais)).toEqual({
      ok: false,
      erros: { 'tanque:a': 'Maior que 0.', 'tanque:b': 'Informe os litros.' },
    });
  });
});

describe('lerSubunidade', () => {
  it('normaliza o código para o formato da API', () => {
    expect(lerSubunidade({ tipo: 'centro_custo', codigo: ' CC-5010 ', nome: 'TI' })).toEqual({
      ok: true,
      valor: { tipo: 'centro_custo', codigo: 'cc_5010', nome: 'TI' },
    });
  });

  it('tipo fora da tela, código e nome inválidos', () => {
    const r = lerSubunidade({ tipo: 'filial', codigo: 'ç!', nome: 'x' });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(Object.keys(r.erros).sort()).toEqual(['codigo', 'nome', 'tipo']);
  });
});

describe('lerCapacidade (tanque por veículo)', () => {
  it('vazio = do modelo; 20..500 L com vírgula; resto é erro', () => {
    expect(lerCapacidade('  ')).toEqual({ ok: true, valor: null });
    expect(lerCapacidade('55,5')).toEqual({ ok: true, valor: 55.5 });
    expect(lerCapacidade('19')).toEqual({ ok: false, erro: MSG_TANQUE });
    expect(lerCapacidade('abc')).toEqual({ ok: false, erro: MSG_TANQUE });
    expect(lerCapacidade('501')).toEqual({ ok: false, erro: MSG_TANQUE });
  });
});
