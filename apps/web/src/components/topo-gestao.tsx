import { ROLES, ROLE_LABELS } from '@frota/auth';
import { Badge, Button } from '@frota/ui';
import { Building2Icon } from 'lucide-react';
import { trocarPapelDemo } from '@/lib/acoes-demo';
import type { Sessao } from '@/lib/sessao';

/**
 * Ações do cabeçalho da gestão: filial e, na sessão simulada, troca de papel para testes.
 * Nome e papel de quem está logado ficam no rodapé da sidebar (NavUser).
 */
export function TopoGestao({ sessao, filiais }: { sessao: Sessao; filiais: number }) {
  return (
    <>
      <Badge
        variant="outline"
        className="hidden h-9 gap-1.5 rounded-lg px-3 text-sm lg:inline-flex"
      >
        <Building2Icon aria-hidden="true" className="size-4! text-muted-foreground" />
        <span className="text-muted-foreground">Filial:</span>
        <span className="font-semibold text-ink">Todas ({filiais})</span>
      </Badge>
      {sessao.simulada && (
        <form action={trocarPapelDemo} className="flex items-center gap-2">
          <label htmlFor="papel-demo" className="hidden text-sm text-muted-foreground sm:inline">
            Papel (demo)
          </label>
          <select
            id="papel-demo"
            name="papel"
            aria-label="Papel (demo)"
            defaultValue={sessao.papeis[0]}
            className="h-11 max-w-36 rounded-lg border border-input bg-card px-2 text-sm shadow-xs md:h-9 md:max-w-none"
          >
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r]}
              </option>
            ))}
          </select>
          <Button type="submit" variant="outline" size="sm" className="h-11 md:h-9">
            Trocar
          </Button>
        </form>
      )}
    </>
  );
}
