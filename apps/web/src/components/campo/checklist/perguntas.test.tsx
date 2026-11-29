import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MODELO } from '@/lib/campo/checklist/__fixtures__/modelo';
import { Perguntas } from './perguntas';

const nada = () => undefined;

describe('Perguntas', () => {
  it('Sim/Não por pergunta, aviso de chamado na resposta problema e erro', () => {
    const html = renderToStaticMarkup(
      <Perguntas
        perguntas={MODELO.perguntas}
        itens={MODELO.itens}
        respostas={{ pneus_bom_estado: 'nao' }}
        itensNok={['buzina']}
        erros={{ pergunta_luz_alerta: 'Responda: Luz de alerta acesa no painel?' }}
        onResponder={nada}
        onAlternarItem={nada}
      />,
    );
    expect(html).toContain('Pneus em bom estado?');
    expect(html.match(/>Sim</g)).toHaveLength(2);
    expect(html).toContain('Vamos abrir um chamado de Pneu automaticamente.');
    expect(html).not.toContain('chamado de Luz de alerta');
    expect(html).toContain('Responda: Luz de alerta acesa no painel?');
    expect(html).toContain('<details');
    expect(html).not.toContain('<details open');
    expect(html).toContain('Outros itens (1 com problema)');
    expect(html).toMatch(/aria-pressed="true"[^>]*>Buzina/);
    expect(html).toContain('Luzes e sinais');
  });
});
