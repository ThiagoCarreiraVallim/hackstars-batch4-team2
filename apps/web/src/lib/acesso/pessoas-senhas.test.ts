import { describe, expect, it } from 'vitest';
import type { Acesso } from './api';
import { avisoArea, ehGestorFilial, lerFiltros } from './pessoas-senhas';

const item = (departamento: string | null): Acesso => ({
  pessoaId: 'p',
  nome: 'X',
  papel: 'condutor',
  departamento,
  telefones: [],
  situacao: 'ativo',
  ultimoAcessoEm: null,
  voce: false,
});

describe('pessoas e senhas', () => {
  it('identifica o gestor de filial', () => {
    expect(ehGestorFilial(['gestor_filial'])).toBe(true);
    expect(ehGestorFilial(['gestor_filial', 'gestao_frota'])).toBe(false);
  });

  it('aviso da área', () => {
    expect(avisoArea(true, [item('Serviços'), item('Peças'), item('Serviços'), item(null)])).toBe(
      'Você vê só as pessoas do setor Serviços, Peças. Cadastro e mudanças de dados são feitos pelo Gestor de Frota. Aqui você pode resetar senhas.',
    );
    expect(avisoArea(true, [])).toMatch(/^Você vê só as pessoas da sua filial\./);
    expect(avisoArea(false, [])).toMatch(/^Cadastro e mudanças/);
  });

  it('lê filtros válidos da URL', () => {
    const id = 'f0000000-0000-4000-8000-00000000000a';
    expect(lerFiltros({ filial_id: id, busca: '  jo ' })).toEqual({ filialId: id, busca: 'jo' });
    expect(lerFiltros({ filial_id: 'x', busca: ' ' })).toEqual({
      filialId: undefined,
      busca: undefined,
    });
  });
});
