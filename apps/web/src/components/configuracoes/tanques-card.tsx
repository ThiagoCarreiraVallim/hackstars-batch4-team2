// "Capacidade do tanque": veículos paginados (40) com busca por placa; cada linha salva
// sozinha. Vazio no campo = usa a capacidade do modelo.
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Label,
  Table,
  TableBody,
  TableHead,
  TableHeader,
  TableRow,
  buttonVariants,
} from '@frota/ui';
import Link from 'next/link';
import type { ResultadoTanque } from '@/lib/configuracoes/acoes';
import type { ListaTanques } from '@/lib/configuracoes/api';
import { hrefTanques } from '@/lib/configuracoes/tela';
import { TanqueLinha } from './tanque-linha';

export interface TanquesCardProps {
  lista: ListaTanques & { pagina: number; paginas: number; busca?: string };
  acao: (veiculoId: string, valor: string) => Promise<ResultadoTanque>;
}

export function TanquesCard({ lista, acao }: TanquesCardProps) {
  const { itens, total, pagina, paginas, busca } = lista;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Capacidade do tanque</CardTitle>
        <CardDescription>
          Litros acima da capacidade viram alerta. Deixe vazio para usar a capacidade do modelo.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <form method="get" action="/configuracoes" className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="aba" value="regras" />
          <div className="flex min-w-56 flex-col gap-1.5">
            <Label htmlFor="busca-tanque">Buscar placa ou modelo</Label>
            <Input
              id="busca-tanque"
              name="busca"
              defaultValue={busca ?? ''}
              placeholder="ABC1D23"
              className="h-11"
            />
          </div>
          <Button type="submit" variant="outline">
            Buscar
          </Button>
        </form>
        {itens.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {busca ? `Nenhum veículo encontrado para "${busca}".` : 'Sem veículos no escopo.'}
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Placa · modelo</TableHead>
                <TableHead className="text-right">Do modelo (L)</TableHead>
                <TableHead>Deste veículo (L)</TableHead>
                <TableHead className="text-right">
                  <span className="sr-only">Ação</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {itens.map((t) => (
                <TanqueLinha key={t.veiculoId} tanque={t} acao={acao} />
              ))}
            </TableBody>
          </Table>
        )}
        {paginas > 1 && (
          <nav aria-label="Páginas de veículos" className="flex items-center justify-between gap-2">
            <span className="text-sm text-muted-foreground tabular-nums">
              Página {pagina} de {paginas} · {total} veículos
            </span>
            <div className="flex gap-2">
              {pagina > 1 && (
                <Link
                  href={hrefTanques(busca, pagina - 1)}
                  scroll={false}
                  className={buttonVariants({ variant: 'outline' })}
                >
                  Anterior
                </Link>
              )}
              {pagina < paginas && (
                <Link
                  href={hrefTanques(busca, pagina + 1)}
                  scroll={false}
                  className={buttonVariants({ variant: 'outline' })}
                >
                  Próxima
                </Link>
              )}
            </div>
          </nav>
        )}
      </CardContent>
    </Card>
  );
}
