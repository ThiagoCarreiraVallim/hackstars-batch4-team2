import { buttonVariants, cn } from '@frota/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ChecklistEmprestimo } from '@/components/campo/emprestimo/checklist-emprestimo';
import { ErroCard } from '@/components/campo/estados';
import { carregarTarefas, tarefaPorId } from '@/lib/emprestimos/campo';
import { obterEmprestimosApi } from '@/lib/emprestimos/cliente';

export const metadata: Metadata = { title: 'Checklist do empréstimo' };
export const dynamic = 'force-dynamic';

export default async function ChecklistEmprestimoPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const r = await carregarTarefas(obterEmprestimosApi('pagina'));
  if (!r.ok) return <ErroCard secao="a tarefa de empréstimo" />;
  const tarefa = tarefaPorId(r.tarefas, id);
  if (!tarefa)
    return (
      <div className="flex flex-col gap-3 rounded-xl border border-dashed bg-card p-6 text-center">
        <p className="text-sm text-muted-foreground">Esta tarefa não é sua ou já foi feita.</p>
        <Link href="/campo" className={cn(buttonVariants({ variant: 'outline' }), 'h-11')}>
          Voltar ao início
        </Link>
      </div>
    );
  return <ChecklistEmprestimo tarefa={tarefa} />;
}
