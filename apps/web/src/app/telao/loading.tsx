import { Skeleton } from '@frota/ui';

export default function CarregandoTelao() {
  return (
    <main
      className="flex min-h-dvh flex-col gap-7 bg-ink px-14 py-10"
      aria-busy="true"
      aria-label="Carregando o telão"
    >
      <Skeleton className="h-10 w-96 bg-white/10" />
      <Skeleton className="h-36 w-full bg-white/10" />
      <div className="grid gap-6 xl:grid-cols-3">
        <Skeleton className="h-72 bg-white/10" />
        <Skeleton className="h-72 bg-white/10" />
        <Skeleton className="h-72 bg-white/10" />
      </div>
    </main>
  );
}
