import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { Acesso } from '@/lib/acesso/api';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('@/lib/acesso/acoes', () => ({ resetarSenha: vi.fn() }));

const { TabelaAcessos, textoConfirmacao, BADGE_ACESSO } = await import('./tabela-acessos');

const base: Acesso = {
  pessoaId: 'p1',
  nome: 'João Simulado',
  papel: 'condutor',
  departamento: 'Serviços',
  telefones: ['(65) •••••-0001'],
  situacao: 'ativo',
  ultimoAcessoEm: null,
  voce: false,
};

describe('TabelaAcessos', () => {
  it('mostra pessoa, nível, celular mascarado, badge e a ação certa', () => {
    const html = renderToStaticMarkup(
      <TabelaAcessos
        ehGestorFilial
        itens={[
          base,
          { ...base, pessoaId: 'p2', nome: 'Maria', situacao: 'sem_acesso', telefones: [] },
          { ...base, pessoaId: 'p3', nome: 'Carla', papel: 'gestor_filial', voce: true },
        ]}
      />,
    );
    expect(html).toContain('João Simulado');
    expect(html).toContain('Serviços');
    expect(html).toContain('Operacional');
    expect(html).toContain('(65) •••••-0001');
    expect(html).toContain('Resetar senha');
    expect(html).toContain('Gerar acesso');
    expect(html).toContain('você');
    expect(html).not.toMatch(/\d{6}/);
  });

  it('textos de confirmação por nível e badges', () => {
    expect(textoConfirmacao('João', true)).toBe(
      'Gerar uma senha temporária para João? A senha atual deixa de valer.',
    );
    expect(textoConfirmacao('João', false)).toMatch(/^Atenção: o reset de senha é tarefa/);
    expect(BADGE_ACESSO.bloqueado).toEqual({ rotulo: 'Bloqueado', variant: 'critico' });
  });
});
