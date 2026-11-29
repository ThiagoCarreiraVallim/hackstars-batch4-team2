import { ROLES, ROLE_LABELS } from '@frota/auth';
import { Badge, Button } from '@frota/ui';
import { Building2Icon } from 'lucide-react';
import { trocarPapelDemo, trocarUsuarioTeste } from '@/lib/acoes-demo';
import { CONTAS_TESTE } from '@/lib/demo';
import type { Sessao } from '@/lib/sessao';

const CLASSE_SELECT =
  'h-11 max-w-36 rounded-lg border border-input bg-card px-2 text-sm shadow-xs md:h-9 md:max-w-none';

/**
 * Ações do cabeçalho da gestão: filial; na sessão simulada, troca de papel para testes; no
 * modo demonstração com usuário `demo_*` (`trocaTeste`, decidido no servidor), troca de
 * usuário de teste. Nome e papel de quem está logado ficam no rodapé da sidebar (NavUser).
 */
export function TopoGestao({
  sessao,
  filiais,
  trocaTeste = false,
}: {
  sessao: Sessao;
  filiais: number;
  trocaTeste?: boolean;
}) {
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
            className={CLASSE_SELECT}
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
      {trocaTeste && (
        <form action={trocarUsuarioTeste} className="flex items-center gap-2">
          <label htmlFor="usuario-teste" className="hidden text-sm text-muted-foreground sm:inline">
            Trocar usuário (teste)
          </label>
          <select
            id="usuario-teste"
            name="usuario"
            aria-label="Trocar usuário (teste)"
            defaultValue={sessao.usuario}
            className={CLASSE_SELECT}
          >
            {CONTAS_TESTE.map((c) => (
              <option key={c.usuario} value={c.usuario}>
                {c.rotulo} ({c.usuario})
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
