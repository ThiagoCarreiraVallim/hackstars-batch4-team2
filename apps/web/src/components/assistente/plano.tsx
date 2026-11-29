import { cn } from '@frota/ui';
import { CheckCircle2Icon, CircleIcon, LoaderCircleIcon } from 'lucide-react';
import type { PassoPlano, StatusPasso } from '@/lib/assistente/estado';

const ROTULO: Record<StatusPasso, string> = {
  pending: 'a fazer',
  running: 'em andamento',
  done: 'feito',
};

function Icone({ status }: { status: StatusPasso }) {
  if (status === 'done') return <CheckCircle2Icon aria-hidden="true" className="size-4 text-ok" />;
  if (status === 'running')
    return (
      <LoaderCircleIcon
        aria-hidden="true"
        className="size-4 animate-spin text-primary motion-reduce:animate-none"
      />
    );
  return <CircleIcon aria-hidden="true" className="size-4 text-muted-foreground" />;
}

/** O plano do turno (evento `plan`) como checklist que se atualiza. */
export function PlanoPassos({ passos }: { passos: PassoPlano[] }) {
  if (!passos.length) return null;
  return (
    <div className="rounded-lg border bg-muted/40 px-3 py-2.5">
      <p className="mb-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
        Plano
      </p>
      <ol aria-label="Plano de passos" className="flex flex-col gap-1.5">
        {passos.map((p) => (
          <li key={p.id} className="flex items-start gap-2 text-sm">
            <span className="mt-0.5">
              <Icone status={p.status} />
            </span>
            <span
              className={cn(
                p.status === 'done' ? 'text-muted-foreground' : 'text-foreground',
                p.status === 'running' && 'font-medium',
              )}
            >
              {p.title}
              <span className="sr-only"> ({ROTULO[p.status]})</span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
