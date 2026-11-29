import { Skeleton } from '@frota/ui';

export default function Carregando() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Carregando o cadastro">
      <Skeleton className="h-10 w-64" />
      <Skeleton className="h-11 w-96" />
      <Skeleton className="h-40 w-full" />
      <Skeleton className="h-80 w-full" />
    </div>
  );
}
