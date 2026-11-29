import { AbasNav, EstadoVazio, PaginaCabecalho, cx, type LinkComponent } from '@frota/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { AbaBloqueios, AbaFiliais, AbaGastos, AbaMetas } from '@/components/relatorios-abas';
import { ABAS_RELATORIO, PERIODOS, lerAba, lerPeriodo, obterRelatorio } from '@/lib/dados';
import { unidadeEscolhida } from '@/lib/filtro-global/cascata';
import { comFiltroGlobal } from '@/lib/filtro-global/estado';
import { filtroGlobalDaPagina } from '@/lib/filtro-global/opcoes';
import { exigirEscopo } from '@/lib/permissao';

export const metadata: Metadata = { title: 'Relatórios' };
export const dynamic = 'force-dynamic';
const NextLink = Link as LinkComponent;

type Busca = Record<string, string | string[] | undefined>;
const um = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function RelatoriosPage({ searchParams }: { searchParams: Promise<Busca> }) {
  const { permitido } = await exigirEscopo('painel:ler');
  if (!permitido)
    return <EstadoVazio titulo="Sem permissão" descricao="Seu perfil não vê os relatórios." />;
  const busca = await searchParams;
  const aba = lerAba(um(busca.aba));
  const periodo = lerPeriodo(um(busca.periodo));
  // a unidade vem do filtro global do topo; o relatório (ainda simulado) é por cidade
  const { filtro, opcoes } = await filtroGlobalDaPagina(busca);
  const r = await obterRelatorio(periodo, unidadeEscolhida(filtro, opcoes)?.cidade ?? null);
  const href = (mais: { aba?: string; periodo?: string }) =>
    comFiltroGlobal(`/relatorios?${new URLSearchParams({ aba, periodo, ...mais })}`, filtro);
  return (
    <>
      <PaginaCabecalho
        titulo="Relatórios"
        subtitulo={`${r.filial ?? 'Todas as filiais'} · ${r.rotuloPeriodo}`}
      />
      <AbasNav
        rotulo="Relatórios"
        ativo={aba}
        Link={NextLink}
        itens={ABAS_RELATORIO.map((a) => ({
          id: a.id,
          rotulo: a.rotulo,
          href: href({ aba: a.id }),
        }))}
      />
      <nav aria-label="Período" className="flex gap-1 overflow-x-auto rounded-lg bg-white p-1">
        {PERIODOS.map((p) => (
          <Link
            key={p.id}
            href={href({ periodo: p.id })}
            scroll={false}
            aria-current={p.id === periodo ? 'true' : undefined}
            className={cx(
              'inline-flex min-h-11 items-center rounded-md px-4 text-sm whitespace-nowrap',
              p.id === periodo ? 'bg-ink font-bold text-white' : 'font-semibold text-muted',
            )}
          >
            {p.rotulo}
          </Link>
        ))}
      </nav>
      {aba === 'gastos' && <AbaGastos r={r} />}
      {aba === 'filiais' && <AbaFiliais r={r} />}
      {aba === 'metas' && <AbaMetas r={r} />}
      {aba === 'bloqueios' && <AbaBloqueios r={r} />}
    </>
  );
}
