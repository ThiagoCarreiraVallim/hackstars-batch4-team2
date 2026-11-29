import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { UsuarioForm } from './usuario-form';

const papeis = [
  { valor: 'admin_ti', rotulo: 'Administrador de TI' },
  { valor: 'diretoria', rotulo: 'Diretoria' },
];
const acao = async () => ({});

describe('UsuarioForm', () => {
  it('criar: login editável, senha obrigatória e sem opção de suspensão', () => {
    const html = renderToStaticMarkup(<UsuarioForm modo="criar" papeis={papeis} acao={acao} />);
    expect(html).toContain('Usuário (login)');
    expect(html).toContain('Criar usuário');
    expect(html).toContain('Administrador de TI');
    expect(html).not.toContain('Conta suspensa');
    expect(html).not.toMatch(/id="username"[^>]*\sdisabled=""/);
  });
  it('editar: login travado, senha opcional, perfis e suspensão marcados', () => {
    const html = renderToStaticMarkup(
      <UsuarioForm
        modo="editar"
        papeis={papeis}
        acao={acao}
        inicial={{ username: 'ana', nome: 'Ana', papeis: ['diretoria'], suspenso: true }}
      />,
    );
    expect(html).toMatch(/id="username"[^>]*\sdisabled=""/);
    expect(html).toContain('Deixe em branco para manter a atual.');
    expect(html).toContain('Salvar alterações');
    expect(html).toContain('Conta suspensa');
    expect(html).toMatch(/<input[^>]*checked=""[^>]*value="diretoria"/);
    expect(html).not.toMatch(/<input[^>]*checked=""[^>]*value="admin_ti"/);
  });
});
