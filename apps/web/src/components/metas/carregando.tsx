// Estado "carregando" das telas de indicadores (loading.tsx do Next): esqueleto do cabeçalho,
// dos filtros, dos cards e do gráfico.
import { Skeleton } from '@frota/ui';

export function Carregando({ cards = 3 }: { cards?: number }) {
  return (
    <div role="status" aria-label="Carregando" className="flex flex-col gap-6">
      <Skeleton className="h-9 w-72" />
      <Skeleton className="h-20 w-full rounded-xl" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: cards }, (_, i) => (
          <Skeleton key={i} className="h-32 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-72 w-full rounded-xl" />
      <span className="sr-only">Carregando…</span>
    </div>
  );
}
