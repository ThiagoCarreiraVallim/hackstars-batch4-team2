import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DialogDescontinuar } from './dialog-descontinuar';

describe('DialogDescontinuar', () => {
  it('fechado não mostra a pergunta', () => {
    const html = renderToStaticMarkup(
      <DialogDescontinuar alvo={null} onConfirmar={() => {}} onFechar={() => {}} />,
    );
    expect(html).not.toContain('Descontinuar mesmo assim?');
  });
});
