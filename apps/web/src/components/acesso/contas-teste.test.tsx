import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ContasTeste } from './contas-teste';

describe('ContasTeste', () => {
  it('tem a caixa tracejada em âmbar, a pílula e um botão por perfil com o login_hint', () => {
    const html = renderToStaticMarkup(<ContasTeste />);
    expect(html).toContain('Contas de teste · entrar direto');
    expect(html).toContain('border-dashed');
    expect(html).toContain('border-atencao/50');
    expect(html).toMatch(/>teste</);
    for (const [rotulo, usuario] of [
      ['Operacional', 'demo_condutor'],
      ['Gestor de departamento', 'demo_gestor_filial'],
      ['Gestor de frota', 'demo_gestao_frota'],
      ['Diretoria', 'demo_diretoria'],
    ]) {
      expect(html).toContain(`>${rotulo}<`);
      expect(html).toContain(`href="/login?hint=${usuario}"`);
    }
    expect(html.match(/href="\/login\?hint=demo_/g)).toHaveLength(4);
  });

  it('não tem campo nem valor de senha', () => {
    const html = renderToStaticMarkup(<ContasTeste />);
    expect(html).not.toContain('type="password"');
    expect(html).not.toMatch(/senha\s*:/i);
  });
});
