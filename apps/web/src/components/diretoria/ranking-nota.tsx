// Ranking das filiais pela Nota da Frota: barras horizontais com a cor da faixa (≥ 85 ok,
// ≥ 65 atenção, abaixo crítico); mostra as 12 melhores e o clique filtra a filial.
import { Badge, cn } from '@frota/ui';
import Link from 'next/link';
import {
  BARRA_FAIXA,
  ROTULO_FAIXA,
  faixaDaNotaTela,
  notaTexto,
} from '@/lib/diretoria/apresentacao';

export interface ItemRanking {
  chave: string;
  rotulo: string;
  empresa?: string | null;
  nota: number | null;
}

export function RankingNota({
  itens,
  selecionada,
  href,
  limite = 12,
}: {
  itens: ItemRanking[];
  selecionada?: string;
  href: (chave: string) => string;
  limite?: number;
}) {
  const visiveis = itens.slice(0, limite);
  return (
    <div className="flex flex-col gap-2">
      <ol className="flex flex-col gap-1">
        {visiveis.map((i, n) => {
          const faixa = faixaDaNotaTela(i.nota);
          const ativa = i.chave === selecionada;
          return (
            <li key={i.chave}>
              <Link
                href={href(i.chave)}
                aria-current={ativa ? 'true' : undefined}
                className={cn(
                  'grid min-h-11 grid-cols-[1.75rem_minmax(0,8rem)_minmax(0,1fr)_3rem] items-center gap-2 rounded-lg px-2 text-sm hover:bg-muted',
                  ativa && 'bg-primary/5 ring-1 ring-primary/30',
                )}
              >
                <span className="text-muted-foreground tabular-nums">{n + 1}º</span>
                <span className="truncate font-medium text-ink">
                  {i.rotulo}
                  {i.empresa && (
                    <span className="block truncate text-xs font-normal text-muted-foreground">
                      {i.empresa}
                    </span>
                  )}
                </span>
                <span aria-hidden="true" className="h-2.5 rounded-full bg-muted">
                  <span
                    className={cn('block h-2.5 rounded-full', BARRA_FAIXA[faixa])}
                    style={{ width: `${Math.max(0, Math.min(100, i.nota ?? 0))}%` }}
                  />
                </span>
                <strong className="text-right tabular-nums">
                  {notaTexto(i.nota)}
                  <span className="sr-only"> · {ROTULO_FAIXA[faixa]}</span>
                </strong>
              </Link>
            </li>
          );
        })}
      </ol>
      {itens.length > limite && (
        <p className="text-xs text-muted-foreground">
          Mostrando as {limite} melhores de {itens.length}.
        </p>
      )}
    </div>
  );
}

export function BadgeNota({ nota }: { nota: number | null }) {
  const faixa = faixaDaNotaTela(nota);
  return (
    <Badge variant={faixa} className="tabular-nums">
      nota {notaTexto(nota)}
    </Badge>
  );
}
