import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { tarefa } from '@/lib/emprestimos/__fixtures__/emprestimos';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));

const { ChecklistEmprestimo } = await import('./checklist-emprestimo');

describe('ChecklistEmprestimo', () => {
  it('cabeçalho, fotos exigidas, hodômetro, combustível, perguntas e envio', () => {
    const html = renderToStaticMarkup(<ChecklistEmprestimo tarefa={tarefa()} />);
    expect(html).toContain('Empréstimo EMP-0002 · checklist de saída');
    expect(html).toContain('TST1A11');
    expect(html).toContain('Strada · Comercial → Serviços');
    expect(html).toContain('Tirar foto: Frente');
    expect(html).toContain('Enquadre: Frente');
    expect(html).toContain('Traseira');
    expect(html).toContain('capture="environment"');
    expect(html).toContain('Hodômetro (km)');
    expect(html).toContain('A partir de 12.345');
    for (const n of ['Reserva', '1/4', '1/2', '3/4', 'Cheio']) expect(html).toContain(n);
    expect(html).toContain('Algum dano novo na lataria?');
    expect(html).toContain('Pneus em bom estado?');
    expect(html).toContain('Observações');
    expect(html).toContain('Enviar checklist');
    expect(html).toContain('Cancelar');
    expect(html).toContain('h-11');
  });

  it('sem foto exigida, pula a câmera; devolução no título', () => {
    const html = renderToStaticMarkup(
      <ChecklistEmprestimo tarefa={tarefa({ etapa: 'devolucao', fotos_exigidas: [] })} />,
    );
    expect(html).toContain('checklist de devolução');
    expect(html).not.toContain('Tirar foto');
  });
});
