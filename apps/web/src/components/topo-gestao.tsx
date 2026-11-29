import { ROLES, ROLE_LABELS } from '@frota/auth';
import { Button } from '@frota/ui';
import { FiltroGlobalTopo } from '@/components/shell/filtro-global';
import { trocarPapelDemo, trocarUsuarioTeste } from '@/lib/acoes-demo';
import { CONTAS_TESTE } from '@/lib/demo';
import type { OpcoesFiltroGlobal } from '@/lib/filtro-global/cascata';
import type { Sessao } from '@/lib/sessao';

const CLASSE_SELECT =
  'h-11 max-w-36 rounded-lg border border-input bg-card px-2 text-sm shadow-xs md:h-9 md:max-w-none';

/**
 * Ações do cabeçalho da gestão: filtro global (empresa, unidade e setor); na sessão simulada, troca de papel para testes; no
 * modo demonstração com usuário `demo_*` (`trocaTeste`, decidido no servidor), troca de
 * usuário de teste. Nome e papel de quem está logado ficam no rodapé da sidebar (NavUser).
 */
export function TopoGestao({
  sessao,
  opcoes,
  trocaTeste = false,
}: {
  sessao: Sessao;
  opcoes: OpcoesFiltroGlobal;
  trocaTeste?: boolean;
}) {
  return (
    <>
      <FiltroGlobalTopo opcoes={opcoes} />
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
