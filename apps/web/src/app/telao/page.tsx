import { cx, buttonVariants, cn } from '@frota/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { QrIlustrativo } from '@/components/qr-ilustrativo';
import { obterTelao } from '@/lib/dados';
import { exigirEscopo } from '@/lib/permissao';
import { lerEtapa, telaoNaEtapa } from '@/lib/telao';

export const metadata: Metadata = { title: 'Telão da demo' };
export const dynamic = 'force-dynamic';

const PASSO = {
  feito: {
    caixa: 'bg-sucesso-suave text-sucesso',
    marca: 'bg-sucesso text-white',
    sub: 'text-sucesso',
  },
  agora: { caixa: 'bg-ciano-claro text-ink', marca: 'bg-ink text-ciano-claro', sub: 'text-ink' },
  aguardando: {
    caixa: 'bg-primary text-white',
    marca: 'bg-white/15 text-white',
    sub: 'text-white/80',
  },
} as const;

export default async function TelaoPage({
  searchParams,
}: {
  searchParams: Promise<{ etapa?: string }>;
}) {
  const { permitido } = await exigirEscopo('painel:ler');
  if (!permitido) return <p className="p-8">Sem permissão.</p>;
  const t = await obterTelao();
  const total = t.etapas.length;
  const e = telaoNaEtapa(t, lerEtapa((await searchParams).etapa, total));

  return (
    <main className="flex min-h-dvh flex-col gap-7 bg-ink px-14 py-10 text-white">
      <header className="flex flex-wrap items-center justify-between gap-6">
        <div className="flex flex-wrap items-baseline gap-4">
          <span className="text-[32px] font-extrabold">Frota 360</span>
          <span className="text-xl text-white/80">
            demonstração ao vivo · HackaLucas · Amazônia Máquinas
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="rounded-full border border-white/40 px-3.5 py-2 text-[15px] font-bold">
            protótipo · dados simulados
          </span>
          <span className="rounded-full border border-white/40 px-3.5 py-2 text-[15px] font-bold">
            Prime: simulador local
          </span>
          <Link
            href="/painel"
            className="flex min-h-11 items-center rounded-xl bg-primary px-4 text-[15px] font-bold"
          >
            Sair do telão
          </Link>
        </div>
      </header>

      <div className="grid flex-1 gap-12 xl:grid-cols-[38rem_minmax(0,1fr)]">
        <section
          aria-labelledby="telao-qr"
          className="flex flex-col items-center gap-5 rounded-3xl bg-white px-10 py-9 text-ink"
        >
          <h1 id="telao-qr" className="text-center text-[40px] leading-tight font-extrabold">
            Jurado: aponte a câmera
          </h1>
          <QrIlustrativo
            semente={424_242}
            modulo={14}
            rotulo="QR que abre o checklist do veículo de demonstração (ilustrativo)"
            className="rounded-2xl border-2 p-4"
          />
          <p className="text-center text-xl leading-relaxed text-foreground">
            Abre o checklist do <strong className="text-ink">{t.placa}</strong>, a miniatura no
            palco. Nada para instalar.
          </p>
          <ol className="grid w-full grid-cols-3 gap-3">
            {t.instrucoes.map((i) => (
              <li
                key={i}
                className="rounded-2xl bg-background p-3.5 text-center text-[17px] font-bold"
              >
                {i}
              </li>
            ))}
          </ol>
          <Link href={t.checklistUrl} className="text-sm font-semibold text-primary underline">
            abrir o checklist neste computador
          </Link>
        </section>

        <div className="flex min-h-0 flex-col gap-6">
          <section
            aria-live="polite"
            aria-label="Situação no Prime"
            className="flex flex-wrap items-center justify-between gap-6 rounded-3xl bg-white px-9 py-7 text-ink"
          >
            <div className="flex flex-col gap-2">
              <span className="text-lg font-bold tracking-widest text-muted-foreground uppercase">
                Abastecimento do {t.placa} no Prime
              </span>
              <span className="text-xl text-foreground">{e.status.nota}</span>
            </div>
            <span
              className={cx(
                'rounded-2xl px-10 py-4 text-7xl font-extrabold tracking-wider whitespace-nowrap',
                e.liberado ? 'bg-sucesso-suave text-sucesso' : 'bg-critico-suave text-critico',
              )}
            >
              {e.status.rotulo}
            </span>
          </section>

          <ol aria-label="Andamento do checklist do jurado" className="grid gap-4 md:grid-cols-4">
            {e.passos.map((p) => (
              <li
                key={p.id}
                aria-current={p.estado === 'agora' ? 'step' : undefined}
                className={cx(
                  'flex flex-col gap-2 rounded-[20px] px-5 py-5',
                  PASSO[p.estado].caixa,
                )}
              >
                <span
                  aria-hidden="true"
                  className={cx(
                    'flex size-10 items-center justify-center rounded-full text-xl font-extrabold',
                    PASSO[p.estado].marca,
                  )}
                >
                  {p.marca}
                </span>
                <span className="text-xl font-extrabold">{p.rotulo}</span>
                <span className={cx('text-[15px] font-semibold', PASSO[p.estado].sub)}>
                  {p.sub}
                </span>
              </li>
            ))}
          </ol>

          <div className="grid gap-4 md:grid-cols-3">
            {e.kpis.map((k) => (
              <div
                key={k.rotulo}
                className="flex flex-col gap-1.5 rounded-[20px] bg-primary px-6 py-5"
              >
                <span className="text-base font-bold tracking-widest text-white/80 uppercase">
                  {k.rotulo}
                </span>
                <span className="text-6xl leading-none font-extrabold tabular-nums">{k.valor}</span>
                <span
                  className={cx(
                    'text-[17px] font-bold',
                    k.destaque ? 'text-sucesso-suave' : 'text-white/80',
                  )}
                >
                  {k.sub}
                </span>
              </div>
            ))}
          </div>

          <section
            aria-label="Registro ao vivo"
            className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden rounded-[20px] border border-white/20 px-6 py-4"
          >
            <span className="text-[15px] font-bold tracking-widest text-white/80 uppercase">
              Ao vivo · trilha de auditoria
            </span>
            <ol aria-live="polite" className="flex flex-col gap-2">
              {e.log.map((l) => (
                <li
                  key={l.hora}
                  className="grid grid-cols-[110px_minmax(0,1fr)] gap-4 text-lg leading-snug"
                >
                  <span className="text-white/80 tabular-nums">{l.hora}</span>
                  <span>{l.texto}</span>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-4">
        <span className="text-[15px] text-white/80">
          Na apresentação o telão acompanha sozinho o checklist do jurado; estes botões servem para
          ensaio e para o plano B sem internet.
        </span>
        <nav aria-label="Controle do apresentador" className="flex gap-2">
          <Link
            href={`/telao?etapa=${Math.max(e.n - 1, 0)}`}
            className="flex min-h-11 items-center rounded-xl border border-white/40 px-4 text-[15px] font-semibold"
          >
            Voltar
          </Link>
          <Link
            href={`/telao?etapa=${Math.min(e.n + 1, total)}`}
            aria-disabled={e.liberado ? 'true' : undefined}
            className={cn(buttonVariants(), 'px-5 text-[15px] font-extrabold')}
          >
            {e.liberado ? 'Concluído' : 'Próximo passo'}
          </Link>
          <Link
            href="/telao"
            className="flex min-h-11 items-center rounded-xl border border-white/40 px-4 text-[15px] font-semibold"
          >
            Reiniciar
          </Link>
        </nav>
      </footer>
    </main>
  );
}
