'use client';

import { Button, Card, CardContent, CardHeader, Skeleton } from '@frota/ui';
import { useRouter } from 'next/navigation';

/** Erro da API: card com botão que recarrega a página. */
export function ErroIndicadores() {
  const router = useRouter();
  return (
    <Card role="alert" className="items-center text-center">
      <CardContent className="flex flex-col items-center gap-3 py-6">
        <p className="font-semibold text-ink">
          Não foi possível carregar os indicadores. Tente de novo.
        </p>
        <Button type="button" onClick={() => router.refresh()}>
          Tentar de novo
        </Button>
      </CardContent>
    </Card>
  );
}

/** Carregando: esqueleto da cadeia de KPIs e dos cards de gráfico. */
export function EsqueletoPainel({ graficos = 4 }: { graficos?: number }) {
  return (
    <div aria-busy="true" aria-label="Carregando indicadores" className="flex flex-col gap-6">
      <Skeleton className="h-14 w-full rounded-xl" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-32 rounded-xl" />
        ))}
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        {Array.from({ length: graficos }, (_, i) => (
          <Card key={i}>
            <CardHeader>
              <Skeleton className="h-5 w-40" />
            </CardHeader>
            <CardContent>
              <Skeleton className="h-64 w-full" />
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
