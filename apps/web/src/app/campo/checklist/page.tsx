import { Card, StatusBadge, buttonClassName, cx } from '@frota/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { acoes, lerPasso, textoRefeitas } from '@/lib/campo-checklist';
import { PASSOS_FOTO, avaliarFoto } from '@/lib/dados';

export const metadata: Metadata = { title: 'Checklist' };

export default async function ChecklistPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const p = lerPasso(await searchParams);
  const a = acoes(p);
  const atual = PASSOS_FOTO[p.passo - 1]!;
  const avaliacao =
    p.estado === 'captura' ? null : avaliarFoto(p.estado === 'tremida' ? 'tremida' : 'boa');

  return (
    <>
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-ink">Checklist · QBX-4F21</h1>
        <span className="text-sm font-semibold text-muted tabular-nums">
          {p.passo}/{p.total}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label="Fotos do checklist"
        aria-valuemin={0}
        aria-valuemax={p.total}
        aria-valuenow={p.passo}
        className="grid gap-1"
        style={{ gridTemplateColumns: `repeat(${p.total}, minmax(0, 1fr))` }}
      >
        {PASSOS_FOTO.map((f, i) => (
          <span
            key={f.posicao}
            className={cx('h-1.5 rounded-full', i < p.passo ? 'bg-primary' : 'bg-border')}
          />
        ))}
      </div>
      <p className="flex flex-wrap gap-2 text-xs">
        <StatusBadge tom="sucesso">QR lido às 07:41 · veículo confirmado</StatusBadge>
        <StatusBadge tom="info">funciona sem sinal</StatusBadge>
      </p>

      <div>
        <h2 className="text-lg font-bold text-ink">{atual.titulo}</h2>
        <p className="text-sm text-muted">{atual.dica}</p>
      </div>

      <div
        aria-hidden="true"
        className={cx(
          'flex aspect-[4/3] items-center justify-center rounded-xl text-sm',
          p.estado === 'captura' ? 'bg-ink text-white/80' : 'bg-background text-muted',
          p.estado === 'tremida' && 'blur-[1px]',
        )}
      >
        {p.estado === 'captura'
          ? 'Câmera do app · enquadre o veículo'
          : `Foto · ${atual.titulo.toLowerCase()}`}
      </div>
      <p className="text-xs text-muted">GPS ok · 28/11 07:42 · câmera do app, sem galeria</p>

      {avaliacao && (
        <Card className="flex flex-col gap-2 p-4" aria-live="polite">
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-ink">{avaliacao.titulo}</span>
            <span className="text-xs text-muted">no celular · sem internet</span>
          </div>
          <p className="text-sm">{avaliacao.texto}</p>
          <ul className="grid grid-cols-3 gap-2">
            {avaliacao.medidores.map((m) => (
              <li key={m.rotulo} className="flex flex-col rounded-lg bg-background p-2 text-center">
                <span className="text-xs text-muted">{m.rotulo}</span>
                <span className={cx('text-sm font-bold', m.ok ? 'text-sucesso' : 'text-critico')}>
                  {m.ok ? '✓ ' : '✗ '}
                  {m.valor}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="flex flex-col gap-2">
        <ol aria-label="Fotos obrigatórias" className="flex gap-2">
          {PASSOS_FOTO.map((f, i) => {
            const feita = i + 1 < p.passo;
            const atual = i + 1 === p.passo;
            return (
              <li
                key={f.posicao}
                title={f.titulo}
                aria-current={atual ? 'step' : undefined}
                className={cx(
                  'flex size-11 items-center justify-center rounded-full text-sm font-bold',
                  feita
                    ? 'bg-sucesso-suave text-sucesso'
                    : atual
                      ? 'bg-accent text-ink'
                      : 'bg-background text-muted',
                )}
              >
                <span aria-hidden="true">{feita ? '✓' : i + 1}</span>
                <span className="sr-only">
                  {f.titulo}
                  {feita ? ' · feita' : ''}
                </span>
              </li>
            );
          })}
        </ol>
        <p className="text-xs text-muted">{textoRefeitas(p)}</p>
      </div>

      <div className="flex flex-col gap-2">
        {p.estado === 'captura' && (
          <Link
            href={a.tirarFoto}
            className={buttonClassName('accent', 'min-h-14 w-full text-base')}
          >
            Tirar foto
          </Link>
        )}
        {p.estado === 'boa' && (
          <>
            <Link
              href={a.usarESeguir}
              className={buttonClassName('accent', 'min-h-14 w-full text-base')}
            >
              {p.passo === p.total ? 'Fotos prontas · revisar e concluir' : 'Usar foto e seguir'}
            </Link>
            <Link href={a.tirarDeNovo} className={buttonClassName('ghost', 'w-full')}>
              Tirar de novo
            </Link>
          </>
        )}
        {p.estado === 'tremida' && (
          <>
            <Link
              href={a.tirarDeNovo}
              className={buttonClassName('accent', 'min-h-14 w-full text-base')}
            >
              Tirar de novo
            </Link>
            <Link href={a.usarMarcada} className={buttonClassName('ghost', 'w-full')}>
              Usar assim · vai marcada para revisão
            </Link>
          </>
        )}
        {a.voltar && (
          <Link href={a.voltar} className={buttonClassName('ghost', 'w-full')}>
            Voltar à foto anterior
          </Link>
        )}
      </div>
    </>
  );
}
