// Comparativo de processos (hoje × com a FrotAI), com tempos estimados: texto fixo de
// apresentação, até o piloto medir com o cliente.
import { Secao, cx } from '@frota/ui';
import Link from 'next/link';
import {
  PROCESSOS,
  type PassoProcesso,
  type ProcessoAntesDepois,
} from '@/lib/antes-depois/processos';
import {
  FILTRO_GLOBAL_VAZIO,
  comFiltroGlobal,
  type FiltroGlobal,
} from '@/lib/filtro-global/estado';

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

/** `filtro`: o filtro global do topo, mantido nos links dos processos. */
export function ComparativoProcessos({
  processo: p,
  filtro = FILTRO_GLOBAL_VAZIO,
}: {
  processo: ProcessoAntesDepois;
  filtro?: FiltroGlobal;
}) {
  return (
    <section aria-labelledby="comparativo" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 id="comparativo" className="text-lg font-bold text-ink">
            Como cada processo muda
          </h2>
          <p className="text-sm text-muted-foreground">
            Tempos de &quot;hoje&quot; estimados a partir do desafio; validar com a gestão de frota.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <nav
            aria-label="Processo"
            className="flex gap-1 rounded-xl border border-border bg-white p-1"
          >
            {PROCESSOS.map((x) => (
              <Link
                key={x.id}
                href={comFiltroGlobal(`/antes-depois?processo=${x.id}`, filtro)}
                scroll={false}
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
        </div>
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <Secao aria-labelledby="hoje" className="flex flex-col gap-3.5 px-6">
          <div className="flex items-baseline justify-between gap-3">
            <h3 id="hoje" className="text-xl font-extrabold text-ink">
              Hoje
            </h3>
            <span className="text-[15px] font-bold text-critico">{p.hoje.total}</span>
          </div>
          <Passos passos={p.hoje.passos} destaque={false} />
        </Secao>
        <Secao
          aria-labelledby="depois"
          className="flex flex-col gap-3.5 border-2 border-primary px-6"
        >
          <div className="flex items-baseline justify-between gap-3">
            <h3 id="depois" className="text-xl font-extrabold text-ink">
              Com a FrotAI
            </h3>
            <span className="text-[15px] font-bold text-sucesso">{p.depois.total}</span>
          </div>
          <Passos passos={p.depois.passos} destaque />
          <div className="mt-auto flex flex-col gap-1 rounded-xl bg-sucesso-suave px-4 py-3.5 text-sucesso">
            <strong className="text-[26px]">{p.ganho}</strong>
            <span className="text-sm">{p.ganhoNota}</span>
          </div>
        </Secao>
      </div>
    </section>
  );
}
