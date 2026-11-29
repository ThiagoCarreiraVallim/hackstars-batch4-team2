import { describe, expect, it } from 'vitest';
import {
  CONTAS_TESTE,
  demoAcessoRapidoAtivo,
  destinoTrocaTeste,
  ehUsuarioTeste,
  hintTeste,
  mostrarTrocaTeste,
} from './demo';

const LIGADO = { DEMO_ACESSO_RAPIDO: '1' };

describe('modo demonstração', () => {
  it('fica desligado por padrão e liga só com 1', () => {
    expect(demoAcessoRapidoAtivo({})).toBe(false);
    expect(demoAcessoRapidoAtivo({ DEMO_ACESSO_RAPIDO: '0' })).toBe(false);
    expect(demoAcessoRapidoAtivo({ DEMO_ACESSO_RAPIDO: 'true' })).toBe(false);
    expect(demoAcessoRapidoAtivo(LIGADO)).toBe(true);
  });

  it('tem uma conta de teste por perfil, com o usuário demo_<papel>', () => {
    expect(CONTAS_TESTE.map((c) => c.rotulo)).toEqual([
      'Operacional',
      'Gestor de departamento',
      'Gestor de frota',
      'Diretoria',
    ]);
    for (const c of CONTAS_TESTE) expect(c.usuario).toBe(`demo_${c.papel}`);
  });

  it('reconhece só demo_ seguido de papel válido', () => {
    expect(ehUsuarioTeste('demo_gestao_frota')).toBe(true);
    expect(ehUsuarioTeste('demo_diretoria')).toBe(true);
    // #127: os demo_ dos papéis extintos não contam mais
    expect(ehUsuarioTeste('demo_admin_ti')).toBe(false);
    expect(ehUsuarioTeste('demo_root')).toBe(false);
    expect(ehUsuarioTeste('gestao_frota')).toBe(false);
    expect(ehUsuarioTeste('p_c0000000000040008000000000000001')).toBe(false);
    expect(ehUsuarioTeste(undefined)).toBe(false);
  });

  it('mostra a troca de usuário só para demo_* em sessão do Logto com o modo ligado', () => {
    const demo = { simulada: false, usuario: 'demo_diretoria' };
    expect(mostrarTrocaTeste(demo, LIGADO)).toBe(true);
    expect(mostrarTrocaTeste(demo, {})).toBe(false);
    expect(mostrarTrocaTeste({ simulada: false, usuario: 'ana' }, LIGADO)).toBe(false);
    expect(mostrarTrocaTeste({ simulada: false }, LIGADO)).toBe(false);
    expect(mostrarTrocaTeste({ ...demo, simulada: true }, LIGADO)).toBe(false);
    expect(mostrarTrocaTeste(null, LIGADO)).toBe(false);
  });

  it('o /login aceita conta de teste pela query ou pela troca pendente', () => {
    expect(hintTeste('demo_condutor', null, LIGADO)).toBe('demo_condutor');
    expect(hintTeste(null, 'demo_diretoria', LIGADO)).toBe('demo_diretoria');
    expect(hintTeste('demo_condutor', 'demo_diretoria', LIGADO)).toBe('demo_condutor');
    expect(hintTeste('demo_root', null, LIGADO)).toBeNull();
    expect(hintTeste('demo_condutor', null, {})).toBeNull();
    expect(hintTeste(null, null, LIGADO)).toBeNull();
  });

  it('a raiz sem sessão segue para o /login quando há troca pendente', () => {
    expect(destinoTrocaTeste(false, 'demo_condutor', LIGADO)).toBe('/login');
    expect(destinoTrocaTeste(true, 'demo_condutor', LIGADO)).toBeNull();
    expect(destinoTrocaTeste(false, undefined, LIGADO)).toBeNull();
    expect(destinoTrocaTeste(false, 'demo_condutor', {})).toBeNull();
  });
});
