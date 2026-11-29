import { describe, expect, it } from 'vitest';
import {
  condutorIdDoUsername,
  ehUsernameDePessoa,
  formatarCelular,
  gerarSenhaTemporaria,
  mascararCelular,
  motivoSenhaRecusada,
  usernameDaPessoa,
} from './acesso';

const ID = '3F2A0000-1111-4222-8333-444455556666';

describe('username da pessoa', () => {
  it('vira p_ + uuid sem hífens em minúsculas, com 34 caracteres', () => {
    const u = usernameDaPessoa(ID);
    expect(u).toBe('p_3f2a0000111142228333444455556666');
    expect(u).toHaveLength(34);
    expect(ehUsernameDePessoa(u)).toBe(true);
  });
  it('recusa outros usernames', () => {
    expect(ehUsernameDePessoa('demo_condutor')).toBe(false);
    expect(ehUsernameDePessoa('p_123')).toBe(false);
    expect(ehUsernameDePessoa(null)).toBe(false);
  });
  it('volta o uuid do condutor', () => {
    expect(condutorIdDoUsername(usernameDaPessoa(ID))).toBe(ID.toLowerCase());
    expect(condutorIdDoUsername('demo_ti')).toBeNull();
  });
});

describe('gerarSenhaTemporaria', () => {
  it('gera 6 dígitos', () => {
    for (let i = 0; i < 50; i++) expect(gerarSenhaTemporaria()).toMatch(/^[1-9]\d{5}$/);
  });
  it('usa o intervalo 100000–999999', () => {
    const pedidos: number[][] = [];
    expect(
      gerarSenhaTemporaria((min, max) => {
        pedidos.push([min, max]);
        return min;
      }),
    ).toBe('100000');
    expect(pedidos).toEqual([[100_000, 1_000_000]]);
  });
});

describe('motivoSenhaRecusada', () => {
  const ctx = { telefones: ['+5565999990001'] };
  it('exige 8 a 64 caracteres', () => {
    expect(motivoSenhaRecusada('1234567', ctx)).toMatch(/pelo menos 8/);
    expect(motivoSenhaRecusada('a'.repeat(65), ctx)).toMatch(/no máximo 64/);
  });
  it('recusa senha só de dígitos com o final do celular', () => {
    expect(motivoSenhaRecusada('12000134', ctx)).toBe('Não use números do seu celular na senha.');
    expect(motivoSenhaRecusada('12345678', ctx)).toBeNull();
    expect(motivoSenhaRecusada('abc00010', ctx)).toBeNull();
  });
});

describe('máscara de celular', () => {
  it('mascara o celular com DDI', () => {
    expect(mascararCelular('+5565999990001')).toBe('(65) •••••-0001');
    expect(mascararCelular('6533330001')).toBe('(65) ••••-0001');
    expect(mascararCelular('+1415555')).toBe('•••• 5555');
  });
  it('formata sem máscara', () => {
    expect(formatarCelular('+5565999990001')).toBe('(65) 99999-0001');
    expect(formatarCelular('123')).toBe('123');
  });
});
