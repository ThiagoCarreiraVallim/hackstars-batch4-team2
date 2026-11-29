import {
  AvisoSimulado,
  AbasNav,
  EstadoVazio,
  PaginaCabecalho,
  cx,
  type LinkComponent,
} from '@frota/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { AbaBloqueios, AbaFiliais, AbaGastos, AbaMetas } from '@/components/relatorios-abas';
import { ABAS_RELATORIO, PERIODOS, lerAba, lerPeriodo, obterRelatorio } from '@/lib/dados';
import { exigirEscopo } from '@/lib/permissao';

export const metadata: Metadata = { title: 'Relatórios' };
export const dynamic = 'force-dynamic';
const NextLink = Link as LinkComponent;

type Busca = { aba?: string; periodo?: string; filial?: string };

export default async function RelatoriosPage({ searchParams }: { searchParams: Promise<Busca> }) {
  const { permitido } = await exigirEscopo('painel:ler');
  if (!permitido)
    return <EstadoVazio titulo="Sem permissão" descricao="Seu perfil não vê os relatórios." />;
  const busca = await searchParams;
  const aba = lerAba(busca.aba);
  const periodo = lerPeriodo(busca.periodo);
  const r = await obterRelatorio(periodo, busca.filial ?? null);
  const href = (mais: Partial<Busca>) =>
    `/relatorios?${new URLSearchParams(
      Object.entries({ aba, periodo, filial: r.filial ?? '', ...mais }).filter(
        (e): e is [string, string] => !!e[1],
      ),
    )}`;
  return (
    <>
      <PaginaCabecalho
        titulo="Relatórios"
        subtitulo={`${r.filial ?? 'Todas as filiais'} · ${r.rotuloPeriodo}`}
        acoes={<AvisoSimulado texto="Dados fictícios" />}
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
      <div className="flex flex-wrap items-center justify-between gap-3">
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
        <form action="/relatorios" className="flex items-center gap-2">
          <input type="hidden" name="aba" value={aba} />
          <input type="hidden" name="periodo" value={periodo} />
          <label htmlFor="filial" className="text-sm font-semibold text-muted">
            Filial
          </label>
          <select
            id="filial"
            name="filial"
            defaultValue={r.filial ?? ''}
            className="min-h-11 rounded-lg border border-border bg-white px-3 text-sm"
          >
            <option value="">Todas</option>
            {r.filiaisDisponiveis.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="min-h-11 rounded-lg bg-primary px-4 text-sm font-semibold text-white"
          >
            Filtrar
          </button>
        </form>
      </div>
      {aba === 'gastos' && <AbaGastos r={r} />}
      {aba === 'filiais' && <AbaFiliais r={r} />}
      {aba === 'metas' && <AbaMetas r={r} />}
      {aba === 'bloqueios' && <AbaBloqueios r={r} />}
    </>
  );
}
