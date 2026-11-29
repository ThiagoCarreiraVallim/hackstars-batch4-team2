import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/acesso/acoes', () => ({ entrarComCelular: vi.fn() }));
const { TelaEntrar } = await import('./tela-entrar');
const { FormCelular } = await import('./form-celular');
const { LoginDividido } = await import('./login-dividido');

describe('TelaEntrar', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('com o modo desligado fica igual ao login por celular, sem contas de teste', () => {
    const html = renderToStaticMarkup(<TelaEntrar contasTeste={false} />);
    const hoje = renderToStaticMarkup(
      <LoginDividido>
        <FormCelular />
      </LoginDividido>,
    );
    expect(html).toBe(hoje);
    expect(html).not.toMatch(/Contas de teste|demo_/);
  });

  it('com o modo ligado mostra os 4 botões abaixo do celular, sem senha no HTML', () => {
    vi.stubEnv('LOGTO_DEMO_PASSWORD', 'senha-de-demo-secreta');
    const html = renderToStaticMarkup(<TelaEntrar contasTeste />);
    expect(html).toContain('Use qualquer um dos seus celulares cadastrados.');
    expect(html).toContain('Equipe administrativa: entrar com usuário');
    expect(html.indexOf('Contas de teste')).toBeGreaterThan(html.indexOf('type="tel"'));
    expect(html.match(/href="\/login\?hint=demo_/g)).toHaveLength(4);
    expect(html).not.toContain('senha-de-demo-secreta');
    expect(html).not.toContain('type="password"');
  });
});
