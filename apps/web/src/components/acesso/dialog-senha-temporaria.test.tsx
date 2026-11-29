import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ConteudoSenhaTemporaria, DialogSenhaTemporaria } from './dialog-senha-temporaria';

const resultado = {
  senhaTemporaria: '483920',
  telefones: ['(65) •••••-0001', '(65) •••••-0002'],
  foraDaFilial: false,
  contaCriada: true,
  desbloqueioImediato: true,
};

describe('ConteudoSenhaTemporaria', () => {
  it('mostra a senha grande, os celulares mascarados e o aviso de uma vez só', () => {
    const html = renderToStaticMarkup(
      <ConteudoSenhaTemporaria nome="João Simulado" resultado={resultado} />,
    );
    expect(html).toContain('483920');
    expect(html).toContain('text-[32px]');
    expect(html).toContain('tabular-nums');
    expect(html).toContain('<strong>João Simulado</strong>');
    expect(html).toContain('(65) •••••-0001, (65) •••••-0002');
    expect(html).toContain('Esta senha aparece só agora.');
    expect(html).not.toContain('fora da filial');
    expect(html).not.toContain('1 hora');
  });

  it('avisa reset fora da filial e bloqueio que não saiu na hora', () => {
    const html = renderToStaticMarkup(
      <ConteudoSenhaTemporaria
        nome="João"
        resultado={{ ...resultado, telefones: [], foraDaFilial: true, desbloqueioImediato: false }}
      />,
    );
    expect(html).toContain('O reset foi feito fora da filial.');
    expect(html).toContain('O bloqueio do Logto expira em até 1 hora.');
    expect(html).toContain('nenhum celular cadastrado');
  });

  it('fechado não renderiza a senha', () => {
    const html = renderToStaticMarkup(
      <DialogSenhaTemporaria nome="João" resultado={null} onFechar={() => {}} />,
    );
    expect(html).not.toContain('483920');
  });
});
