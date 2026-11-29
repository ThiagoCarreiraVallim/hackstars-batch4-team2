// Tarefas de empréstimo no app do condutor (/campo): quem foi indicado para o checklist de
// saída ou de devolução. Falha da API não derruba a tela inicial.
import type { EmprestimosApi, Tarefa } from './api';

export type CargaTarefas = { ok: true; tarefas: Tarefa[] } | { ok: false };

export async function carregarTarefas(api: Pick<EmprestimosApi, 'tarefas'>): Promise<CargaTarefas> {
  try {
    return { ok: true, tarefas: await api.tarefas() };
  } catch {
    return { ok: false };
  }
}

export const tarefaPorId = (tarefas: Tarefa[], id: string) =>
  tarefas.find((t) => t.emprestimoId === id) ?? null;

export const hrefTarefa = (t: Pick<Tarefa, 'emprestimoId'>) =>
  `/campo/emprestimo/${encodeURIComponent(t.emprestimoId)}`;
