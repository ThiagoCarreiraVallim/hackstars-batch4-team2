import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { detalhe } from '@/lib/emprestimos/__fixtures__/emprestimos';
import { DetalheEmprestimo } from './detalhe-emprestimo';

describe('DetalheEmprestimo', () => {
  it('dois checklists, diferença crítica e histórico', () => {
    const html = renderToStaticMarkup(<DetalheEmprestimo detalhe={detalhe()} />);
    expect(html).toContain('Comercial → Serviços · Carlos Dias · 3 dias · Atendimento em campo');
    expect(html).toContain('Checklist de saída (Comercial)');
    expect(html).toContain('Checklist de devolução (Serviços)');
    expect(html).toContain('12.400');
    expect(html).toContain('Cheio');
    expect(html).toContain('Pneu gasto');
    expect(html).toContain('bg-critico-suave');
    expect(html).toContain(
      '398 km rodados · combustível C → 1/2 · problema novo: Pneus em bom estado?',
    );
    expect(html).toContain('Histórico');
    expect(html).toContain('Pedido por Marta (Serviços) para 3 dias.');
  });

  it('checklist não feito aparece como pendente; recusa mostra o motivo', () => {
    const d = detalhe();
    const html = renderToStaticMarkup(
      <DetalheEmprestimo
        detalhe={{
          ...d,
          motivoRecusa: 'Veículo em revisão',
          diferenca: null,
          devolucao: { ...d.devolucao, feitoEm: null, por: null },
        }}
      />,
    );
    expect(html).toContain('pendente · responsável: Marta Silva');
    expect(html).toContain('Recusado: Veículo em revisão');
    expect(html).not.toContain('km rodados');
  });
});
