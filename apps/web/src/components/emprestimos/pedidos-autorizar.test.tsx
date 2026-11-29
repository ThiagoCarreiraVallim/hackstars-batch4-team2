import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { emprestimo } from '@/lib/emprestimos/__fixtures__/emprestimos';

vi.mock('@/lib/emprestimos/acoes', () => ({
  autorizarEmprestimoAcao: vi.fn(),
  recusarEmprestimoAcao: vi.fn(),
}));

const { PedidosAutorizar } = await import('./pedidos-autorizar');

describe('PedidosAutorizar', () => {
  it('card de atenção com autorizar e recusar por pedido', () => {
    const html = renderToStaticMarkup(<PedidosAutorizar pedidos={[emprestimo()]} />);
    expect(html).toContain('Pedidos para autorizar');
    expect(html).toContain('border-atencao');
    expect(html).toContain('EMP-0001 · TST1A11 · Comercial → Serviços');
    expect(html).toContain('Carlos Dias · 3 dias · Atendimento em campo');
    expect(html).toContain('Autorizar');
    expect(html).toContain('Recusar');
  });

  it('sem pedidos não mostra nada', () => {
    expect(renderToStaticMarkup(<PedidosAutorizar pedidos={[]} />)).toBe('');
  });
});
