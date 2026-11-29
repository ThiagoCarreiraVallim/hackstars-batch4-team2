// Tarefa de empréstimo no início do /campo (o tarefasCard do protótipo). Sem tarefa, ou com a
// API fora, não mostra nada.
import { buttonVariants, cn } from '@frota/ui';
import Link from 'next/link';
import type { Tarefa } from '@/lib/emprestimos/api';
import { carregarTarefas, hrefTarefa, type CargaTarefas } from '@/lib/emprestimos/campo';
import { rotuloEtapa, textoTarefa } from '@/lib/emprestimos/checklist';
import { obterEmprestimosApi } from '@/lib/emprestimos/cliente';

export function CartaoTarefa({ tarefa }: { tarefa: Tarefa }) {
  const etapa = rotuloEtapa(tarefa.etapa);
  return (
    <section className="flex flex-col gap-2 rounded-2xl border-2 border-primary bg-card p-4">
      <p className="text-xs font-semibold tracking-wide text-primary uppercase">
        Tarefa · empréstimo {tarefa.codigo}
      </p>
      <h2 className="text-lg font-semibold text-ink">
        Checklist de {etapa} · {tarefa.veiculo.placa}
      </h2>
      <p className="text-sm text-muted-foreground">{textoTarefa(tarefa)}</p>
      <Link href={hrefTarefa(tarefa)} className={cn(buttonVariants(), 'h-11 w-full')}>
        Fazer checklist de {etapa}
      </Link>
    </section>
  );
}

export async function TarefasEmprestimo({
  carregar = () => carregarTarefas(obterEmprestimosApi('pagina')),
}: {
  carregar?: () => Promise<CargaTarefas>;
} = {}) {
  const r = await carregar();
  if (!r.ok || !r.tarefas.length) return null;
  return (
    <>
      {r.tarefas.map((t) => (
        <CartaoTarefa key={`${t.emprestimoId}:${t.etapa}`} tarefa={t} />
      ))}
    </>
  );
}
