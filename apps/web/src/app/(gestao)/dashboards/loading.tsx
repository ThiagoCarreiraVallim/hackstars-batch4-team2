import { Skeleton } from '@frota/ui';

export default function CarregandoDashboards() {
  return (
    <div aria-busy="true" aria-label="Carregando os dashboards" className="flex flex-col gap-4">
      <Skeleton className="h-10 w-64 rounded-lg" />
      <div className="grid gap-4 md:grid-cols-2">
        <Skeleton className="h-48 rounded-xl" />
        <Skeleton className="h-48 rounded-xl" />
      </div>
    </div>
  );
}
