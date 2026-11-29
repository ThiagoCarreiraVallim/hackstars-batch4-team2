import { AvisoSimulado, Secao, EstadoVazio, PaginaCabecalho, cx } from '@frota/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { obterAntesDepois, type PassoProcesso } from '@/lib/dados';
import { exigirEscopo } from '@/lib/permissao';

export const metadata: Metadata = { title: 'Antes × Depois' };
export const dynamic = 'force-dynamic';

function Passos({ passos, destaque }: { passos: PassoProcesso[]; destaque: boolean }) {
  return (
    <ol className="flex flex-col gap-2">
      {passos.map((s, i) => (
        <li
          key={s.texto}
          className="grid min-h-10 grid-cols-[32px_minmax(0,1fr)_80px] items-center gap-3 border-b border-border/60"
        >
          <span
            aria-hidden="true"
            className={cx(
              'flex size-7 items-center justify-center rounded-full text-[13px] font-bold',
              destaque ? 'bg-primary text-white' : 'bg-background text-foreground',
            )}
          >
            {i + 1}
          </span>
          <span className="text-[15px]">{s.texto}</span>
          <span className="text-right text-sm font-semibold text-muted-foreground tabular-nums">
            {s.tempo}
          </span>
        </li>
      ))}
    </ol>
  );
}

export default async function AntesDepoisPage({
  searchParams,
}: {
  searchParams: Promise<{ processo?: string }>;
}) {
  const { permitido } = await exigirEscopo('painel:ler');
  if (!permitido) return <EstadoVazio titulo="Sem permissão" />;
  const d = await obterAntesDepois((await searchParams).processo);
  const p = d.processo;

  return (
    <>
      <PaginaCabecalho
        titulo="Antes × Depois"
        subtitulo='Tempos de "hoje" são estimativas a partir do desafio (2-3 h no fechamento) e devem ser validados com a gestão de frota.'
        acoes={
          <>
            <AvisoSimulado />
            <nav
              aria-label="Processo"
              className="flex gap-1 rounded-xl border border-border bg-white p-1"
            >
              {d.processos.map((x) => (
                <Link
                  key={x.id}
                  href={`/antes-depois?processo=${x.id}`}
                  aria-current={x.id === p.id ? 'page' : undefined}
                  className={cx(
                    'inline-flex min-h-11 items-center rounded-lg px-4 text-sm',
                    x.id === p.id ? 'bg-ink font-bold text-white' : 'font-semibold text-foreground',
                  )}
                >
                  {x.rotulo}
                </Link>
              ))}
            </nav>
          </>
        }
      />

      <div className="grid gap-5 lg:grid-cols-2">
        <Secao aria-labelledby="hoje" className="flex flex-col gap-3.5 px-6">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="hoje" className="text-xl font-extrabold text-ink">
              Hoje
            </h2>
            <span className="text-[15px] font-bold text-critico">{p.hoje.total}</span>
          </div>
          <Passos passos={p.hoje.passos} destaque={false} />
        </Secao>
        <Secao
          aria-labelledby="depois"
          className="flex flex-col gap-3.5 border-2 border-primary px-6"
        >
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="depois" className="text-xl font-extrabold text-ink">
              Com o Frota 360
            </h2>
            <span className="text-[15px] font-bold text-sucesso">{p.depois.total}</span>
          </div>
          <Passos passos={p.depois.passos} destaque />
          <div className="mt-auto flex flex-col gap-1 rounded-xl bg-sucesso-suave px-4 py-3.5 text-sucesso">
            <strong className="text-[26px]">{p.ganho}</strong>
            <span className="text-sm">{p.ganhoNota}</span>
          </div>
        </Secao>
      </div>

      <Secao aria-labelledby="indicadores" className="flex flex-col gap-2.5 px-6 py-5">
        <h2 id="indicadores" className="text-lg font-bold text-ink">
          Indicadores de melhoria (seção 7 do desafio)
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[15px]">
            <thead>
              <tr className="text-left text-muted-foreground">
                {['Indicador', 'Hoje', 'Com a solução', 'Medido em'].map((t) => (
                  <th key={t} className="border-b border-border px-2 py-2.5 font-semibold">
                    {t}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {d.indicadores.map((i) => (
                <tr key={i.indicador} className="border-b border-border/60 last:border-b-0">
                  <td className="px-2 py-2.5">{i.indicador}</td>
                  <td className="px-2 py-2.5">{i.hoje}</td>
                  <td className="px-2 py-2.5 font-bold">{i.comSolucao}</td>
                  <td className="px-2 py-2.5 text-muted-foreground">{i.medidoEm}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Secao>
    </>
  );
}
