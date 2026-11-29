import { EstadoVazio, buttonVariants, cn } from '@frota/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { PainelDashboard } from '@/components/dashboards/painel-dashboard';
import { MSG_SEM_PERFIL, obterDashboardsApi, podeVerDashboards } from '@/lib/dashboards/cliente';
import { chipsDePeriodo, filtrosDaBusca } from '@/lib/dashboards/filtros';
import { carregarDashboard, rotuloAtualizacao } from '@/lib/dashboards/tela';
import type { Busca } from '@/lib/filtro-global/estado';
import { opcoesFiltroGlobal } from '@/lib/filtro-global/opcoes';
import { menuGestao } from '@/lib/navegacao';
import { obterSessao } from '@/lib/sessao';

export const metadata: Metadata = { title: 'Dashboard' };
export const dynamic = 'force-dynamic';

export default async function DashboardPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Busca>;
}) {
  const sessao = await obterSessao();
  if (!sessao || !podeVerDashboards(sessao))
    return <EstadoVazio titulo="Sem permissão" descricao={MSG_SEM_PERFIL} />;

  const [{ id }, busca] = await Promise.all([params, searchParams]);
  const tela = await carregarDashboard(
    obterDashboardsApi('pagina'),
    id,
    filtrosDaBusca(busca, new Date()),
    opcoesFiltroGlobal,
  );
  if (!tela.ok)
    return (
      <EstadoVazio
        titulo={tela.erro}
        acao={
          <Link href="/dashboards" className={cn(buttonVariants(), 'h-11')}>
            Ver meus dashboards
          </Link>
        }
      />
    );

  return (
    <PainelDashboard
      dashboard={tela.dashboard}
      dados={tela.dados?.widgets ?? null}
      erroDados={tela.erroDados}
      atualizacao={rotuloAtualizacao(tela.dados?.geradoEm)}
      periodos={chipsDePeriodo(`/dashboards/${id}`, busca)}
      permitidos={menuGestao(sessao).map((i) => i.href)}
      nomes={tela.nomes}
    />
  );
}
