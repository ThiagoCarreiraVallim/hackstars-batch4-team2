import { describe, expect, it, vi } from 'vitest';
import {
  destinoComHint,
  destinoEntrar,
  destinoInicial,
  erroCelular,
  erroTrocaSenha,
  mascararDigitacao,
  mensagemIdentificar,
  opcoesSignIn,
  primeiroNome,
} from './entrar';

const HINT = 'p_c0000000000040008000000000000001';

describe('celular em /entrar', () => {
  it('mascara enquanto digita', () => {
    expect(mascararDigitacao('')).toBe('');
    expect(mascararDigitacao('6')).toBe('(6');
    expect(mascararDigitacao('659')).toBe('(65) 9');
    expect(mascararDigitacao('6599999')).toBe('(65) 9999-9');
    expect(mascararDigitacao('65999990001')).toBe('(65) 99999-0001');
    expect(mascararDigitacao('6533330001')).toBe('(65) 3333-0001');
    expect(mascararDigitacao('65999990001999')).toBe('(65) 99999-0001');
  });
  it('exige DDD', () => {
    expect(erroCelular('99990001')).toBe('Digite o celular com DDD.');
    expect(erroCelular('(65) 99999-0001')).toBeNull();
  });
});

describe('mensagemIdentificar', () => {
  it('tem o texto de cada situação', () => {
    expect(mensagemIdentificar({ situacao: 'ok', loginHint: HINT })).toBeNull();
    expect(mensagemIdentificar({ situacao: 'nao_cadastrado' })).toMatch(/não está cadastrado/);
    expect(mensagemIdentificar({ situacao: 'inativo' })).toBe(
      'Cadastro inativo. Procure o gestor de frota.',
    );
    expect(mensagemIdentificar({ situacao: 'sem_acesso' })).toMatch(/ainda não foi criado/);
    expect(mensagemIdentificar({ situacao: 'bloqueado', ate: '2026-06-01T17:30:00Z' })).toBe(
      'Acesso bloqueado após 5 tentativas. Tente de novo às 13:30 ou peça ao gestor da sua filial uma senha nova.',
    );
    expect(mensagemIdentificar({ situacao: 'bloqueado' })).toMatch(/em 1 hora/);
  });
});

describe('login com código de acesso', () => {
  it('monta o destino e as opções do signIn só para código válido', () => {
    expect(destinoComHint(HINT)).toBe(`/login?hint=${HINT}`);
    expect(opcoesSignIn(HINT, 'http://web')).toEqual({
      redirectUri: 'http://web/callback',
      loginHint: HINT,
      firstScreen: 'identifier:sign_in',
      identifiers: ['username'],
    });
    expect(opcoesSignIn('demo_admin_ti', 'http://web')).toBeUndefined();
    expect(opcoesSignIn(null, 'http://web')).toBeUndefined();
  });

  it('no modo demonstração aceita também a conta de teste demo_<papel>', () => {
    expect(opcoesSignIn('demo_gestao_frota', 'http://web', true)).toEqual({
      redirectUri: 'http://web/callback',
      loginHint: 'demo_gestao_frota',
      firstScreen: 'identifier:sign_in',
      identifiers: ['username'],
    });
    expect(opcoesSignIn(HINT, 'http://web', true)?.loginHint).toBe(HINT);
    expect(opcoesSignIn('demo_root', 'http://web', true)).toBeUndefined();
    expect(opcoesSignIn('admin', 'http://web', true)).toBeUndefined();
  });
});

describe('troca de senha', () => {
  it('valida tamanho e repetição', () => {
    expect(erroTrocaSenha('curta', 'curta')).toMatch(/8 caracteres/);
    expect(erroTrocaSenha('senha-boa-1', 'senha-boa-2')).toBe('As duas senhas não são iguais.');
    expect(erroTrocaSenha('senha-boa-1', 'senha-boa-1')).toBeNull();
    expect(primeiroNome('João Simulado')).toBe('João');
    expect(primeiroNome(null)).toBe('tudo bem');
  });

  it('a raiz manda para /trocar-senha com senha temporária', async () => {
    const inicio = () => '/campo';
    const comTroca = vi.fn().mockResolvedValue({ trocarSenha: true });
    expect(await destinoInicial({ simulada: false }, comTroca, inicio)).toBe('/trocar-senha');
    expect(
      await destinoInicial({ simulada: false }, async () => ({ trocarSenha: false }), inicio),
    ).toBe('/campo');
    expect(
      await destinoInicial({ simulada: false }, () => Promise.reject(new Error('x')), inicio),
    ).toBe('/campo');
    const naoChama = vi.fn();
    expect(await destinoInicial({ simulada: true }, naoChama, inicio)).toBe('/campo');
    expect(await destinoInicial(null, naoChama, inicio)).toBe('/campo');
    expect(naoChama).not.toHaveBeenCalled();
  });
});

describe('destinoEntrar', () => {
  it('só mostra /entrar com Logto e sem sessão', () => {
    const base = { simulada: false, logtoConfigurado: true, logado: false };
    expect(destinoEntrar(base)).toBeNull();
    expect(destinoEntrar({ ...base, logado: true })).toBe('/');
    expect(destinoEntrar({ ...base, simulada: true })).toBe('/');
    expect(destinoEntrar({ ...base, logtoConfigurado: false })).toBe('/conta');
  });
});
