import { describe, expect, it, vi } from 'vitest';
import { IDS, tarefa } from './__fixtures__/emprestimos';
import { carregarTarefas, hrefTarefa, tarefaPorId } from './campo';

describe('tarefas de empréstimo no /campo', () => {
  it('carrega; falha da API não derruba a tela', async () => {
    const t = tarefa();
    expect(await carregarTarefas({ tarefas: vi.fn().mockResolvedValue([t]) })).toEqual({
      ok: true,
      tarefas: [t],
    });
    expect(await carregarTarefas({ tarefas: vi.fn().mockRejectedValue(new Error('x')) })).toEqual({
      ok: false,
    });
  });

  it('acha pelo id e monta o link', () => {
    const t = tarefa();
    expect(tarefaPorId([t], IDS.emp)).toBe(t);
    expect(tarefaPorId([t], 'outro')).toBeNull();
    expect(hrefTarefa(t)).toBe(`/campo/emprestimo/${IDS.emp}`);
  });
});
