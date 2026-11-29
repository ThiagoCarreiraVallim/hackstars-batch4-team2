import { Card, CardContent, CardHeader, Skeleton } from '@frota/ui';

/** Carregando o resultado: esqueleto do gráfico e da tabela. */
export function EsqueletoResultado() {
  return (
    <Card aria-busy="true" aria-label="Carregando a visão">
      <CardHeader>
        <Skeleton className="h-5 w-64" />
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <Skeleton className="h-72 w-full" />
        <Skeleton className="h-40 w-full" />
      </CardContent>
    </Card>
  );
}

/** Carregando a página inteira (loading.tsx). */
export function EsqueletoVisao() {
  return (
    <div
      aria-busy="true"
      aria-label="Carregando a visão personalizada"
      className="flex flex-col gap-6"
    >
      <Skeleton className="h-14 w-full rounded-xl" />
      <div className="grid gap-6 lg:grid-cols-2">
        <Skeleton className="h-80 rounded-xl" />
        <Skeleton className="h-80 rounded-xl" />
      </div>
      <EsqueletoResultado />
    </div>
  );
}
