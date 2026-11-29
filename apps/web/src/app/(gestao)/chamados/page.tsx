import { can } from '@frota/auth';
import { AbasNav, PaginaCabecalho, buttonVariants, cn } from '@frota/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { ErroChamados } from '@/components/chamados/erro-chamados';
import { ChamadosSemPermissao } from '@/components/chamados/estados-chamados';
import { KanbanChamados } from '@/components/chamados/kanban-chamados';
import { OrdensCarregando, OrdensServico } from '@/components/chamados/ordens-servico';
import { obterChamadosApi } from '@/lib/chamados-api/cliente';
import {
  carregarKanban,
  hrefChamados,
  lerFiltrosPagina,
  podeFiltrarChamados,
  podeReabrirChamado,
} from '@/lib/chamados-api/kanban';
import { opcoesFiltroGlobal } from '@/lib/filtro-global/opcoes';
import { obterOperacaoApi } from '@/lib/operacao-api/cliente';
import { carregarOrdens, hojeMt } from '@/lib/operacao-api/ordens-servico';
import { exigirEscopo } from '@/lib/permissao';

export const metadata: Metadata = { title: 'Chamados' };
export const dynamic = 'force-dynamic';

async function AbaOrdens({ podeOs }: { podeOs: boolean }) {
  const carga = await carregarOrdens(obterOperacaoApi('pagina'));
  return <OrdensServico carga={carga} podeOs={podeOs} hoje={hojeMt()} />;
}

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
    return (
      <>
        {cabecalho}
        <Suspense fallback={<OrdensCarregando />}>
          <AbaOrdens podeOs={can(sessao, 'manutencoes:editar')} />
        </Suspense>
      </>
    );
  }

  const agora = new Date();
  const api = obterChamadosApi('pagina');
  // empresa, unidade e setor vêm do filtro global do topo (opções divididas com a casca)
  const { unidades } = await opcoesFiltroGlobal();
  const resultado = await carregarKanban(api, filtros, agora, podeFiltrar, unidades);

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
      <div className="flex">{chipAtrasados}</div>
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
