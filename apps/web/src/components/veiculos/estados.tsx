// Estados das telas de veículos: erro da API (com "Tentar de novo") e carregando (Skeleton).
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Skeleton,
  buttonVariants,
} from '@frota/ui';
import Link from 'next/link';

export function ErroApi({ mensagem, href }: { mensagem: string; href: string }) {
  return (
    <Card role="alert">
      <CardHeader>
        <CardTitle>Não foi possível carregar os dados</CardTitle>
        <CardDescription>{mensagem}</CardDescription>
      </CardHeader>
      <CardContent>
        <Link href={href} className={buttonVariants({ variant: 'outline' })}>
          Tentar de novo
        </Link>
      </CardContent>
    </Card>
  );
}

export function CarregandoLista() {
  return (
    <div aria-busy="true" aria-label="Carregando veículos" className="flex flex-col gap-4">
      <Skeleton className="h-9 w-48" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-28" />
        ))}
      </div>
      <Skeleton className="h-11 w-full" />
      {Array.from({ length: 8 }, (_, i) => (
        <Skeleton key={i} className="h-11 w-full" />
      ))}
    </div>
  );
}

export function CarregandoFicha() {
  return (
    <div
      aria-busy="true"
      aria-label="Carregando a ficha do veículo"
      className="flex flex-col gap-4"
    >
      <Skeleton className="h-5 w-40" />
      <Skeleton className="h-32 w-full" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-28" />
        ))}
      </div>
      <Skeleton className="h-72 w-full" />
    </div>
  );
}
