// Estado de erro das telas de indicadores: card com a mensagem e o botão de tentar de novo
// (um link para a mesma URL, que refaz a busca no servidor).
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  buttonVariants,
} from '@frota/ui';
import Link from 'next/link';

export function EstadoErro({ href, detalhe }: { href: string; detalhe?: string }) {
  return (
    <Card role="alert" className="border-critico/30">
      <CardHeader>
        <CardTitle className="text-base text-ink">
          Não foi possível carregar. Tente de novo.
        </CardTitle>
        {detalhe && <CardDescription>{detalhe}</CardDescription>}
      </CardHeader>
      <CardContent>
        <Link href={href} className={buttonVariants({ variant: 'outline' })}>
          Tentar de novo
        </Link>
      </CardContent>
    </Card>
  );
}
