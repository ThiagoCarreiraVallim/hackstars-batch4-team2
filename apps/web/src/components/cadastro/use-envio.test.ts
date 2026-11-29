import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@frota/ui', () => ({ toast: { success: vi.fn(), warning: vi.fn() } }));
const { useEnvio } = await import('./use-envio');

function Teste() {
  const { estado, pendente, onSubmit } = useEnvio(async () => ({ ok: true }), { limpar: true });
  return createElement('form', { onSubmit }, `${String(estado.ok)}-${String(pendente)}`);
}

describe('useEnvio', () => {
  it('começa sem resultado e sem envio pendente', () => {
    expect(renderToStaticMarkup(createElement(Teste))).toBe('<form>null-false</form>');
  });
});
