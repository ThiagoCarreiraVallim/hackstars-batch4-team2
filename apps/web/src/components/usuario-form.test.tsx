import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { UsuarioForm } from './usuario-form';

const papeis = [
  { valor: 'gestao_frota', rotulo: 'Gestor de frota' },
  { valor: 'diretoria', rotulo: 'Diretoria' },
];
const acao = async () => ({});

describe('UsuarioForm', () => {
  it('criar: login editável, senha obrigatória e sem opção de suspensão', () => {
    const html = renderToStaticMarkup(<UsuarioForm modo="criar" papeis={papeis} acao={acao} />);
    expect(html).toContain('Usuário (login)');
    expect(html).toContain('Criar usuário');
    expect(html).toContain('Gestor de frota');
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
    expect(html).not.toMatch(/<input[^>]*checked=""[^>]*value="gestao_frota"/);
  });

  it('WhatsApp do agente: no editar mostra o atual mascarado e a opção de remover', () => {
    const criar = renderToStaticMarkup(<UsuarioForm modo="criar" papeis={papeis} acao={acao} />);
    expect(criar).toContain('WhatsApp do agente');
    expect(criar).not.toContain('remover_telefone');
    const editar = renderToStaticMarkup(
      <UsuarioForm modo="editar" papeis={papeis} acao={acao} telefoneAtual="(66) •••••-0001" />,
    );
    expect(editar).toContain('Atual: (66) •••••-0001. Deixe em branco para manter.');
    expect(editar).toContain('name="remover_telefone"');
    const semNumero = renderToStaticMarkup(
      <UsuarioForm modo="editar" papeis={papeis} acao={acao} />,
    );
    expect(semNumero).toContain('Atual: nenhum.');
    expect(semNumero).not.toContain('remover_telefone');
  });

  it('gestor de filial marcado mostra os setores (C4) com a dica e o erro', () => {
    const html = renderToStaticMarkup(
      <UsuarioForm
        modo="editar"
        papeis={[...papeis, { valor: 'gestor_filial', rotulo: 'Gestor de filial' }]}
        acao={acao}
        setores={[{ id: 'd1', nome: 'Serviços' }]}
        inicial={{ username: 'g', nome: 'G', papeis: ['gestor_filial'], departamentos: ['d1'] }}
      />,
    );
    expect(html).toContain('Setores que este gestor acompanha');
    expect(html).toContain(
      'O gestor só vê veículos, pessoas, gastos e metas dos setores marcados.',
    );
    expect(html).toContain('<input type="hidden" name="departamentos" value="d1"/>');
  });
  it('sem gestor de filial, sem o grupo de setores', () => {
    const html = renderToStaticMarkup(
      <UsuarioForm modo="criar" papeis={papeis} acao={acao} setores={[{ id: 'd1', nome: 'X' }]} />,
    );
    expect(html).not.toContain('Setores que este gestor acompanha');
  });
});
