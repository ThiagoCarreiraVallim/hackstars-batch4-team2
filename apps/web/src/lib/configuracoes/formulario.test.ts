import { describe, expect, it } from 'vitest';
import { MSG_FAIXA, MSG_HORA, MSG_TANQUE, lerCapacidade, lerFormularioRegras } from './formulario';

const VALIDO = {
  regra_id: 'x',
  hora_inicio: '05:00',
  hora_fim: '21:00',
  intervalo_minimo_min: '120',
  max_por_dia: '3',
  gasolina_min: '9',
  gasolina_max: '13',
  etanol_min: '6',
  etanol_max: '12,5',
  diesel_min: '5',
  diesel_max: '13',
};

const form = (dados: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(dados)) f.set(k, v);
  return f;
};

describe('lerFormularioRegras', () => {
  it('monta o corpo do PATCH (vírgula decimal)', () => {
    expect(lerFormularioRegras(form(VALIDO))).toEqual({
      ok: true,
      valor: {
        hora_inicio: '05:00',
        hora_fim: '21:00',
        intervalo_minimo_min: 120,
        max_por_dia: 3,
        faixas_km_l: {
          gasolina: { min: 9, max: 13 },
          etanol: { min: 6, max: 12.5 },
          diesel: { min: 5, max: 13 },
        },
      },
    });
  });

  it('mensagens por campo: hora, faixa invertida, janela e limites', () => {
    const r = lerFormularioRegras(
      form({
        ...VALIDO,
        hora_inicio: '25:00',
        etanol_min: '12',
        etanol_max: '6',
        max_por_dia: '0',
        intervalo_minimo_min: '1,5',
        diesel_min: '',
      }),
    );
    expect(r).toEqual({
      ok: false,
      erros: {
        hora_inicio: MSG_HORA,
        max_por_dia: 'Pelo menos 1 por dia.',
        intervalo_minimo_min: 'Use um número inteiro.',
        diesel_min: 'Número inválido.',
      },
    });
    const faixa = lerFormularioRegras(form({ ...VALIDO, etanol_min: '12', etanol_max: '6' }));
    expect(faixa.ok || faixa.erros).toEqual({ etanol_max: MSG_FAIXA });
    const janela = lerFormularioRegras(
      form({ ...VALIDO, hora_inicio: '22:00', hora_fim: '05:00' }),
    );
    expect(janela.ok || janela.erros.hora_fim).toBe('O início precisa ser antes do fim.');
  });
});

describe('lerCapacidade', () => {
  it('vazio = modelo; 20..500 L; resto é erro', () => {
    expect(lerCapacidade('  ')).toEqual({ ok: true, valor: null });
    expect(lerCapacidade('55,5')).toEqual({ ok: true, valor: 55.5 });
    expect(lerCapacidade('19')).toEqual({ ok: false, erro: MSG_TANQUE });
    expect(lerCapacidade('abc')).toEqual({ ok: false, erro: MSG_TANQUE });
    expect(lerCapacidade('501')).toEqual({ ok: false, erro: MSG_TANQUE });
  });
});
