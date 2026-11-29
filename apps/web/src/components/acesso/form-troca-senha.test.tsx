import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/acesso/acoes', () => ({ trocarSenha: vi.fn() }));
const { FormTrocaSenha } = await import('./form-troca-senha');

describe('FormTrocaSenha', () => {
  it('cumprimenta pelo primeiro nome e pede a senha duas vezes', () => {
    const html = renderToStaticMarkup(<FormTrocaSenha primeiroNome="João" />);
    expect(html).toContain('Crie a sua senha.');
    expect(html).toContain('Você entrou com uma senha temporária gerada pelo seu gestor.');
    expect(html).toContain('Olá, João. Escolha uma senha com pelo menos 8 caracteres.');
    expect(html).toContain('Nova senha');
    expect(html).toContain('Repita a senha');
    expect(html.match(/type="password"/g)).toHaveLength(2);
    expect(html).toContain('Mostrar');
    expect(html).toContain('Salvar e entrar');
  });
});
