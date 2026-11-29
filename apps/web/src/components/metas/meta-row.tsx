// Linha de meta (versão shadcn do `metaRow` do protótipo): nome, sub-texto, barra com a risca
// da meta e o badge "% da meta" (≤ 100 ok, ≤ 105 atenção, > 105 crítico).
import { Badge, cn } from '@frota/ui';
import { varianteGasto } from '@/lib/metas/agregar';

const COR_BARRA = {
  ok: 'bg-ok',
  atencao: 'bg-atencao',
  critico: 'bg-critico',
  neutro: 'bg-muted-foreground',
} as const;

export interface MetaRowProps {
  rotulo: string;
  detalhe: string;
  /** Realizado em % da meta; null = sem meta ou sem dado. */
  pct: number | null;
}

export function MetaRow({ rotulo, detalhe, pct }: MetaRowProps) {
  const variante = varianteGasto(pct);
  // escala até 120 % (ou o realizado, se passou): a meta fica sempre visível
  const escala = Math.max(120, pct ?? 0);
  const largura = pct === null ? 0 : Math.min(100, (pct / escala) * 100);
  const risca = (100 / escala) * 100;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col">
          <span className="text-sm font-medium text-ink">{rotulo}</span>
          <span className="text-xs text-muted-foreground tabular-nums">{detalhe}</span>
        </div>
        <Badge variant={variante} className="shrink-0 tabular-nums">
          {pct === null ? 'sem meta' : `${pct}% da meta`}
        </Badge>
      </div>
      <div
        role="meter"
        aria-label={`${rotulo}: ${pct === null ? 'sem dado' : `${pct}% da meta`}`}
        aria-valuemin={0}
        aria-valuemax={escala}
        aria-valuenow={pct ?? 0}
        className="relative h-2 rounded-full bg-muted"
      >
        <span
          className={cn('block h-2 rounded-full', COR_BARRA[variante])}
          style={{ width: `${largura}%` }}
        />
        <span
          aria-hidden="true"
          className="absolute -top-1 h-4 w-0.5 rounded bg-ink"
          style={{ left: `${risca}%` }}
        />
      </div>
    </div>
  );
}
