import { MAX_MENSAGEM_CHAT } from '@frota/domain';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Compositor, teclaEnvia } from './compositor';

const noop = () => {};

describe('Compositor', () => {
  it('campo com rótulo, limite e o botão de enviar desligado enquanto vazio', () => {
    const html = renderToStaticMarkup(
      <Compositor enviando={false} onEnviar={noop} onParar={noop} />,
    );
    expect(html).toContain(
      '<label for="pergunta-assistente" class="sr-only">Pergunte ao assistente</label>',
    );
    expect(html).toContain(`maxLength="${MAX_MENSAGEM_CHAT}"`);
    expect(html).toContain('aria-label="Enviar pergunta"');
    expect(html).toMatch(/disabled=""[^>]*aria-label="Enviar pergunta"/);
  });

  it('com turno no ar, botão de parar; com confirmação pendente, campo bloqueado', () => {
    expect(renderToStaticMarkup(<Compositor enviando onEnviar={noop} onParar={noop} />)).toContain(
      'aria-label="Parar a resposta"',
    );
    const bloqueado = renderToStaticMarkup(
      <Compositor enviando={false} bloqueado onEnviar={noop} onParar={noop} />,
    );
    expect(bloqueado).toContain('Responda a confirmação acima');
  });
});

describe('teclaEnvia', () => {
  const ev = (key: string, shiftKey = false, isComposing = false) =>
    ({ key, shiftKey, nativeEvent: { isComposing } }) as never;
  it('Enter envia; Shift+Enter e composição (IME) não', () => {
    expect(teclaEnvia(ev('Enter'))).toBe(true);
    expect(teclaEnvia(ev('Enter', true))).toBe(false);
    expect(teclaEnvia(ev('Enter', false, true))).toBe(false);
    expect(teclaEnvia(ev('a'))).toBe(false);
  });
});
