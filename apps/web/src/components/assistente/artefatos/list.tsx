import type { ArtefatoDe } from '@frota/domain';
import { Badge } from '@frota/ui';
import { ChevronRightIcon } from 'lucide-react';
import Link from 'next/link';
import { formatarUnidade } from '@/lib/assistente/formato';
import { MolduraArtefato, type PropsArtefato } from './moldura';

type Item = ArtefatoDe<'list'>['items'][number];

const VARIANTE = { ok: 'ok', alerta: 'atencao', critico: 'critico', neutro: 'neutro' } as const;

function valorDoCampo(c: NonNullable<Item['fields']>[number]): string {
  if (c.value === null) return '—';
  return typeof c.value === 'number' ? formatarUnidade(c.value, c.unit) : c.value;
}

function Conteudo({ item }: { item: Item }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold text-ink">{item.title}</span>
        {item.status && <Badge variant={VARIANTE[item.tone ?? 'neutro']}>{item.status}</Badge>}
      </div>
      {item.subtitle && <span className="text-sm text-muted-foreground">{item.subtitle}</span>}
      {item.fields?.length ? (
        <dl className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {item.fields.map((c) => (
            <div key={c.label} className="flex gap-1">
              <dt className="text-muted-foreground">{c.label}:</dt>
              <dd className="font-medium tabular-nums">{valorDoCampo(c)}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </div>
  );
}

/** `list` → lista de itens; o de veículo abre a ficha. */
export function ArtefatoList({
  artefato: a,
  recorte,
  destino,
  linkDoItem,
  acoes,
}: PropsArtefato<ArtefatoDe<'list'>> & {
  linkDoItem?: (id: string | undefined, indice: number) => string | null;
}) {
  const nota = [
    a.note,
    a.total !== undefined && a.total > a.items.length
      ? `Mostrando ${a.items.length} de ${a.total}.`
      : null,
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <MolduraArtefato
      titulo={a.title}
      subtitulo={a.subtitle}
      recorte={recorte}
      destino={destino}
      acoes={acoes}
      nota={nota || undefined}
    >
      {a.items.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhum item.</p>
      ) : (
        <ul className="relative flex max-h-[28rem] flex-col divide-y overflow-auto rounded-lg border">
          {a.items.map((item, i) => {
            const href = linkDoItem?.(item.id, i) ?? null;
            return (
              <li key={item.id ?? `${item.title}-${i}`}>
                {href ? (
                  <Link
                    href={href}
                    className="flex min-h-11 items-center gap-3 px-3 py-2.5 hover:bg-muted focus-visible:bg-muted"
                  >
                    <Conteudo item={item} />
                    <ChevronRightIcon aria-hidden="true" className="size-4 text-muted-foreground" />
                    <span className="sr-only">Abrir a ficha</span>
                  </Link>
                ) : (
                  <div className="flex min-h-11 items-center px-3 py-2.5">
                    <Conteudo item={item} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </MolduraArtefato>
  );
}
