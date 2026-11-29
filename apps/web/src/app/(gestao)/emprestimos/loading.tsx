import { Skeleton } from '@frota/ui';

export default function CarregandoEmprestimos() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Carregando empréstimos">
      <Skeleton className="h-9 w-72" />
      <Skeleton className="h-56 w-full" />
      <Skeleton className="h-64 w-full" />
    </div>
  );
}
