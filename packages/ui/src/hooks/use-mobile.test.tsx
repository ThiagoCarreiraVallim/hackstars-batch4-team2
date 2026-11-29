import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { useIsMobile } from './use-mobile';

function Sonda() {
  return <span>{useIsMobile() ? 'celular' : 'desktop'}</span>;
}

describe('useIsMobile', () => {
  it('no servidor (sem window) começa como desktop', () => {
    expect(renderToStaticMarkup(<Sonda />)).toBe('<span>desktop</span>');
  });
});
