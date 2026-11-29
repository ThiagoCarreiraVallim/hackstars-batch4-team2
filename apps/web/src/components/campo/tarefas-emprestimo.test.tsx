import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { IDS, tarefa } from '@/lib/emprestimos/__fixtures__/emprestimos';

vi.mock('@/lib/emprestimos/cliente', () => ({ obterEmprestimosApi: () => ({ tarefas: vi.fn() }) }));

const { CartaoTarefa, TarefasEmprestimo } = await import('./tarefas-emprestimo');

describe('TarefasEmprestimo', () => {
  it('cartão da tarefa com o link para o checklist', () => {
    const html = renderToStaticMarkup(<CartaoTarefa tarefa={tarefa()} />);
    expect(html).toContain('Tarefa · empréstimo EMP-0002');
    expect(html).toContain('Checklist de saída · TST1A11');
    expect(html).toContain(
      'O Comercial está emprestando este veículo ao Serviços. Responsável: Marta.',
    );
    expect(html).toContain(`href="/campo/emprestimo/${IDS.emp}"`);
    expect(html).toContain('Fazer checklist de saída');
    expect(html).toContain('border-primary');
  });

  it('lista as tarefas; sem tarefa ou com erro, nada', async () => {
    const com = await TarefasEmprestimo({
      carregar: async () => ({ ok: true, tarefas: [tarefa({ etapa: 'devolucao' })] }),
    });
    expect(renderToStaticMarkup(<>{com}</>)).toContain('Fazer checklist de devolução');
    expect(
      await TarefasEmprestimo({ carregar: async () => ({ ok: true, tarefas: [] }) }),
    ).toBeNull();
    expect(await TarefasEmprestimo({ carregar: async () => ({ ok: false }) })).toBeNull();
  });
});
