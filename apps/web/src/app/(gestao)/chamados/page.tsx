import { can } from '@frota/auth';
import { AbasNav, PaginaCabecalho, buttonVariants, cn } from '@frota/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ErroChamados } from '@/components/chamados/erro-chamados';
import { ChamadosSemPermissao } from '@/components/chamados/estados-chamados';
import { FiltroChamados } from '@/components/chamados/filtro-chamados';
import { KanbanChamados } from '@/components/chamados/kanban-chamados';
import { OrdensServico } from '@/components/chamados/ordens-servico';
import { obterChamadosApi } from '@/lib/chamados-api/cliente';
import {
  carregarKanban,
  carregarOpcoesFiltro,
  hrefChamados,
  lerFiltrosPagina,
  podeFiltrarChamados,
  podeReabrirChamado,
} from '@/lib/chamados-api/kanban';
import { listarOrdensServico } from '@/lib/dados';
import { exigirEscopo } from '@/lib/permissao';

export const metadata: Metadata = { title: 'Chamados' };
export const dynamic = 'force-dynamic';

export default async function ChamadosPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { sessao, permitido } = await exigirEscopo('chamados:gerir');
  if (!permitido) return <ChamadosSemPermissao />;
  const filtros = lerFiltrosPagina(await searchParams);
  const podeFiltrar = podeFiltrarChamados(sessao);

  const cabecalho = (
    <>
      <PaginaCabecalho
        titulo="Chamados"
        subtitulo="Valide, trate e resolva. Quem pediu acompanha o status pelo WhatsApp."
      />
      <AbasNav
        rotulo="Seções de chamados"
        ativo={filtros.aba}
        itens={[
          { id: 'chamados', rotulo: 'Chamados', href: hrefChamados(filtros, { aba: 'chamados' }) },
          { id: 'os', rotulo: 'Ordens de serviço', href: hrefChamados(filtros, { aba: 'os' }) },
        ]}
      />
    </>
  );

  if (filtros.aba === 'os') {
    const ordens = await listarOrdensServico();
    return (
      <>
        {cabecalho}
        <OrdensServico ordens={ordens} podeOs={can(sessao, 'manutencoes:editar')} />
      </>
    );
  }

  const agora = new Date();
  const api = obterChamadosApi('pagina');
  const [resultado, opcoes] = await Promise.all([
    carregarKanban(api, filtros, agora, podeFiltrar),
    podeFiltrar ? carregarOpcoesFiltro(api) : null,
  ]);

  const chipAtrasados = (
    <Link
      href={hrefChamados(filtros, { soAtrasados: !filtros.soAtrasados, mais: 0 })}
      scroll={false}
      aria-pressed={filtros.soAtrasados}
      className={cn(
        buttonVariants({ variant: filtros.soAtrasados ? 'default' : 'outline' }),
        'rounded-full',
      )}
    >
      Só atrasados
    </Link>
  );

  return (
    <>
      {cabecalho}
      {opcoes ? (
        <FiltroChamados
          filiais={opcoes.filiais}
          departamentos={opcoes.departamentos}
          filial={filtros.filial}
          departamento={filtros.departamento}
          acoes={chipAtrasados}
        />
      ) : (
        <div className="flex">{chipAtrasados}</div>
      )}
      {resultado.ok ? (
        <KanbanChamados
          dados={resultado.dados}
          agora={agora}
          podeReabrir={podeReabrirChamado(sessao)}
          hrefMaisResolvidos={hrefChamados(filtros, { mais: filtros.mais + 1 })}
        />
      ) : (
        <ErroChamados mensagem={resultado.erro} />
      )}
    </>
  );
}
