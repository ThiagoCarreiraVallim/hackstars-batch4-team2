import { describe, expect, it } from 'vitest';
import {
  cidadeAConfirmar,
  lerPrecoLitro,
  mensagemPrecoInvalido,
  precoLitroSchema,
} from './preco-posto';

describe('preço do litro no Cadastro', () => {
  it('aceita vírgula, ponto e R$; vazio é sem mudança', () => {
    expect(lerPrecoLitro('6,39')).toEqual({ ok: true, valor: 6.39 });
    expect(lerPrecoLitro(' R$ 6.199 ')).toEqual({ ok: true, valor: 6.199 });
    expect(lerPrecoLitro('5')).toEqual({ ok: true, valor: 5 });
    expect(lerPrecoLitro('')).toEqual({ ok: true, valor: null });
    expect(lerPrecoLitro('   ')).toEqual({ ok: true, valor: null });
  });

  it('recusa zero, 20 ou mais, texto e casas demais', () => {
    for (const t of ['0', '0,00', '20', '25,10', 'abc', '6,3999', '1.234,50', '-3'])
      expect(lerPrecoLitro(t)).toEqual({ ok: false });
  });

  it('schema zod com a mesma faixa (> 0 e < 20)', () => {
    expect(precoLitroSchema.safeParse(19.999).success).toBe(true);
    expect(precoLitroSchema.safeParse(0).success).toBe(false);
    expect(precoLitroSchema.safeParse(20).success).toBe(false);
    expect(precoLitroSchema.safeParse(6.3999).success).toBe(false);
  });

  it('mensagem por combustível', () => {
    expect(mensagemPrecoInvalido('diesel')).toBe('Preço do diesel inválido.');
    expect(mensagemPrecoInvalido('gasolina')).toBe('Preço da gasolina inválido.');
    expect(mensagemPrecoInvalido('diesel_s10')).toBe('Preço do diesel S10 inválido.');
  });
});

describe('cidadeAConfirmar', () => {
  it('vazia ou "Não informada" fica a confirmar', () => {
    expect(cidadeAConfirmar('Não informada')).toBe(true);
    expect(cidadeAConfirmar(' nao informada ')).toBe(true);
    expect(cidadeAConfirmar('')).toBe(true);
    expect(cidadeAConfirmar(null)).toBe(true);
    expect(cidadeAConfirmar('Sinop')).toBe(false);
  });
});
