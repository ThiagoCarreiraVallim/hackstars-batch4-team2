import { AvisoSimulado, buttonClassName, cx } from '@frota/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { obterTelao } from '@/lib/dados';
import { exigirEscopo } from '@/lib/permissao';

export const metadata: Metadata = { title: 'Telão da demo' };
export const dynamic = 'force-dynamic';

export default async function TelaoPage({
  searchParams,
}: {
  searchParams: Promise<{ etapa?: string }>;
}) {
  const { permitido } = await exigirEscopo('painel:ler');
  if (!permitido) return <p className="p-8">Sem permissão.</p>;
  const t = await obterTelao();
  const n = Math.min(Math.max(Number((await searchParams).etapa) || 0, 0), t.etapas.length);
  const liberado = n >= t.etapas.length;
  const ind = liberado ? t.depois : t.antes;

  return (
    <main className="flex min-h-dvh flex-col gap-8 bg-ink p-10 text-white">
      <header className="flex items-center justify-between">
        <span className="text-2xl font-bold">Frota 360 · Amazônia Máquinas</span>
        <AvisoSimulado />
      </header>
      <div className="grid flex-1 gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <section className="flex flex-col items-center justify-center gap-4 rounded-2xl bg-white p-8 text-ink">
          <h1 className="text-center text-3xl font-bold">Faça o checklist do {t.placa}</h1>
          <div
            aria-label="QR code do checklist de demonstração"
            role="img"
            className="grid size-72 grid-cols-9 gap-1 rounded-xl border-4 border-ink p-3"
          >
            {Array.from({ length: 81 }, (_, i) => (
              <span key={i} className={(i * 13) % 5 < 2 ? 'bg-ink' : 'bg-white'} />
            ))}
          </div>
          <p className="text-center text-lg text-muted">Aponte a câmera do celular · {t.modelo}</p>
          <Link href={t.checklistUrl} className="text-sm font-semibold text-primary underline">
            abrir o checklist neste computador
          </Link>
        </section>
        <section className="flex flex-col gap-6">
          <div
            className={cx(
              'rounded-2xl p-8 text-center',
              liberado ? 'bg-sucesso-suave text-sucesso' : 'bg-critico-suave text-critico',
            )}
            aria-live="polite"
          >
            <span className="block text-lg font-semibold">Situação no Prime</span>
            <span className="text-6xl font-black tracking-tight">
              {liberado ? t.depois.prime : t.antes.prime}
            </span>
          </div>
          <ol className="grid grid-cols-4 gap-3">
            {t.etapas.map((e, i) => (
              <li
                key={e.id}
                className={cx(
                  'rounded-xl p-4 text-center text-lg font-semibold',
                  i < n ? 'bg-accent text-ink' : 'bg-primary text-white/85',
                )}
              >
                {i < n ? '✓ ' : ''}
                {e.rotulo}
              </li>
            ))}
          </ol>
          <div className="grid grid-cols-2 gap-4">
            <div className="rounded-2xl bg-primary p-6">
              <span className="block text-white/85">Checklists em dia</span>
              <span className="text-5xl font-bold">{ind.checklistsEmDia}</span>
            </div>
            <div className="rounded-2xl bg-primary p-6">
              <span className="block text-white/85">Bloqueados no Prime</span>
              <span className="text-5xl font-bold">{ind.bloqueados}</span>
            </div>
          </div>
        </section>
      </div>
      <footer className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-white/80">Ensaio / plano B sem internet:</span>
        <Link href={`/telao?etapa=${Math.max(n - 1, 0)}`} className={buttonClassName('ghost')}>
          ← Etapa anterior
        </Link>
        <Link
          href={`/telao?etapa=${Math.min(n + 1, t.etapas.length)}`}
          className={buttonClassName('accent')}
        >
          Próxima etapa →
        </Link>
        <Link href="/telao" className={buttonClassName('ghost')}>
          Reiniciar
        </Link>
        <Link href="/painel" className="ml-auto text-white/85 underline">
          voltar ao painel
        </Link>
      </footer>
    </main>
  );
}
