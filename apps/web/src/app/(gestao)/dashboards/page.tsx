import { EstadoVazio, PaginaCabecalho } from '@frota/ui';
import type { Metadata } from 'next';
import { ListaDashboards } from '@/components/dashboards/lista-dashboards';
import { NovoDashboard } from '@/components/dashboards/novo-dashboard';
import { MSG_SEM_PERFIL, obterDashboardsApi, podeVerDashboards } from '@/lib/dashboards/cliente';
import { carregarLista } from '@/lib/dashboards/tela';
import { obterSessao } from '@/lib/sessao';

export const metadata: Metadata = { title: 'Dashboards' };
export const dynamic = 'force-dynamic';

export default async function DashboardsPage() {
  const sessao = await obterSessao();
  if (!podeVerDashboards(sessao))
    return <EstadoVazio titulo="Sem permissão" descricao={MSG_SEM_PERFIL} />;

  const { dashboards, erro } = await carregarLista(obterDashboardsApi('pagina'));
  return (
    <>
      <PaginaCabecalho
        titulo="Dashboards"
        subtitulo="Painéis salvos que se atualizam sozinhos, com os dados da sua área"
        acoes={<NovoDashboard />}
      />
      <ListaDashboards dashboards={dashboards} erro={erro} />
    </>
  );
}
