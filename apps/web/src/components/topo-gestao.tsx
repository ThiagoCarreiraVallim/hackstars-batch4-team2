import { ROLES, ROLE_LABELS } from '@frota/auth';
import { Button } from '@frota/ui';
import Link from 'next/link';
import { trocarPapelDemo } from '@/lib/acoes-demo';
import type { Sessao } from '@/lib/sessao';

/** Topo da gestão: filial, usuário e, na sessão simulada, troca de papel para testes. */
export function TopoGestao({ sessao, filiais }: { sessao: Sessao; filiais: number }) {
  return (
    <>
      <span className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm">
        <span className="text-muted">Filial:</span>
        <span className="ml-1 font-semibold text-ink">Todas ({filiais})</span>
      </span>
      {sessao.simulada && (
        <form action={trocarPapelDemo} className="flex items-center gap-2">
          <label htmlFor="papel-demo" className="text-sm text-muted">
            Papel (demo)
          </label>
          <select
            id="papel-demo"
            name="papel"
            defaultValue={sessao.papeis[0]}
            className="min-h-11 rounded-lg border border-border bg-white px-2 text-sm"
          >
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r]}
              </option>
            ))}
          </select>
          <Button type="submit" variant="ghost">
            Trocar
          </Button>
        </form>
      )}
      <Link
        href="/conta"
        className="flex min-h-11 flex-col justify-center rounded-lg px-2 text-right hover:bg-background"
      >
        <span className="text-sm font-semibold text-ink">{sessao.nome}</span>
        <span className="text-xs text-muted">{sessao.papelRotulo}</span>
      </Link>
    </>
  );
}
