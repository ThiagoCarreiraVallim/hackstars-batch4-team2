import type { Metadata } from 'next';
import { CartaoTarefa } from '@/components/campo/tarefas-emprestimo';
import { ErroCard } from '@/components/campo/estados';
import { carregarTarefas } from '@/lib/emprestimos/campo';
import { obterEmprestimosApi } from '@/lib/emprestimos/cliente';

export const metadata: Metadata = { title: 'Tarefas de empréstimo' };
export const dynamic = 'force-dynamic';

export default async function TarefasEmprestimoPage() {
  const r = await carregarTarefas(obterEmprestimosApi('pagina'));
  return (
    <>
      <h1 className="text-lg font-semibold text-ink">Tarefas de empréstimo</h1>
      {!r.ok ? (
        <ErroCard secao="as tarefas de empréstimo" />
      ) : r.tarefas.length ? (
        r.tarefas.map((t) => <CartaoTarefa key={`${t.emprestimoId}:${t.etapa}`} tarefa={t} />)
      ) : (
        <p className="rounded-xl border border-dashed bg-card p-6 text-center text-sm text-muted-foreground">
          Nenhuma tarefa de empréstimo.
        </p>
      )}
    </>
  );
}
