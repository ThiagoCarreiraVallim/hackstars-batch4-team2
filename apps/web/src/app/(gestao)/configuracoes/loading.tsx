import { Skeleton } from '@frota/ui';

export default function CarregandoConfiguracoes() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Carregando configurações">
      <Skeleton className="h-9 w-64" />
      <Skeleton className="h-11 w-full max-w-xl" />
      <Skeleton className="h-72 w-full" />
    </div>
  );
}
