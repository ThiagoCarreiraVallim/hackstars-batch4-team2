import { Skeleton } from '@frota/ui';

export default function CarregandoAssistente() {
  return (
    <div
      aria-busy="true"
      aria-label="Carregando o assistente"
      className="flex h-[calc(100dvh-var(--header-height)-2.5rem)] min-h-[30rem] gap-4 lg:h-[calc(100dvh-var(--header-height)-4rem)]"
    >
      <Skeleton className="hidden w-72 shrink-0 rounded-xl md:block" />
      <Skeleton className="flex-1 rounded-xl" />
    </div>
  );
}
