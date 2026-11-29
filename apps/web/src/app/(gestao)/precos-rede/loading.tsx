import { Skeleton } from '@frota/ui';

export default function CarregandoPrecosRede() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Carregando preços da rede">
      <Skeleton className="h-9 w-64" />
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-96 w-full" />
    </div>
  );
}
