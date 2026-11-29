import { Skeleton } from '@frota/ui';

export default function CarregandoDepartamentos() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Carregando departamentos">
      <Skeleton className="h-9 w-64" />
      <Skeleton className="h-64 w-full" />
      <Skeleton className="h-40 w-full" />
    </div>
  );
}
