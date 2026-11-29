// Peças comuns dos cartões de artefato: o recorte (período, empresa, unidade e setor), o botão
// "Abrir no painel", a moldura (Card) e a tabela alternativa dos gráficos (acessibilidade).
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  buttonVariants,
  cn,
} from '@frota/ui';
import { ArrowUpRightIcon } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import type { Recorte } from '@/lib/assistente/destino';

export interface PropsArtefato<A> {
  artefato: A;
  recorte: Recorte;
  /** href do "Abrir no painel"; `null` = sem tela equivalente (ou a pessoa não vê a tela). */
  destino: string | null;
  /** Botões extras no rodapé (ex.: "Fixar no painel", #107). */
  acoes?: ReactNode;
}

/** "out/2026 · Empresa: X · Unidade: Y · Setor: Z"; sem área escolhida, "toda a sua área". */
export function textoDoRecorte(r: Recorte): string {
  const partes = [
    r.periodo,
    r.empresa && `Empresa: ${r.empresa}`,
    r.unidade && `Unidade: ${r.unidade}`,
    r.setor && `Setor: ${r.setor}`,
  ].filter(Boolean) as string[];
  if (!r.empresa && !r.unidade && !r.setor) partes.push('Toda a sua área');
  return partes.join(' · ');
}

export function AbrirNoPainel({ href }: { href: string }) {
  return (
    <Link
      href={href}
      className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'h-11 sm:h-9')}
    >
      Abrir no painel
      <ArrowUpRightIcon aria-hidden="true" />
    </Link>
  );
}

export function RodapeArtefato({
  recorte,
  destino,
  nota,
  acoes,
}: {
  recorte: Recorte;
  destino: string | null;
  nota?: ReactNode;
  acoes?: ReactNode;
}) {
  return (
    <div className="flex w-full flex-wrap items-center justify-between gap-x-4 gap-y-2 text-sm">
      <div className="flex min-w-0 flex-col gap-0.5 text-muted-foreground">
        <span>{textoDoRecorte(recorte)}</span>
        {nota && <span className="text-xs">{nota}</span>}
      </div>
      {(acoes || destino) && (
        <div className="flex flex-wrap items-center gap-2">
          {acoes}
          {destino && <AbrirNoPainel href={destino} />}
        </div>
      )}
    </div>
  );
}

export function MolduraArtefato({
  titulo,
  subtitulo,
  recorte,
  destino,
  nota,
  acoes,
  children,
  className,
}: {
  titulo: string;
  subtitulo?: string;
  recorte: Recorte;
  destino: string | null;
  nota?: ReactNode;
  acoes?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Card className={cn('gap-4', className)}>
      <CardHeader>
        <CardTitle className="text-base font-semibold text-ink">
          <h3>{titulo}</h3>
        </CardTitle>
        {subtitulo && <CardDescription>{subtitulo}</CardDescription>}
      </CardHeader>
      <CardContent className="min-w-0">{children}</CardContent>
      <CardFooter>
        <RodapeArtefato recorte={recorte} destino={destino} nota={nota} acoes={acoes} />
      </CardFooter>
    </Card>
  );
}

/** Tabela que acompanha o gráfico (leitor de tela e quem prefere ler os números). */
export function TabelaAlternativa({
  legenda,
  colunas,
  linhas,
}: {
  legenda: string;
  colunas: string[];
  linhas: string[][];
}) {
  return (
    <details className="group mt-2 rounded-lg border">
      <summary className="flex min-h-11 cursor-pointer items-center px-3 text-sm font-medium text-primary">
        Ver como tabela
      </summary>
      <div className="relative max-h-80 overflow-auto border-t">
        <Table>
          <TableCaption className="sr-only">{legenda}</TableCaption>
          <TableHeader className="bg-muted">
            <TableRow>
              {colunas.map((c, i) => (
                <TableHead
                  key={c}
                  scope="col"
                  className={cn('px-3 font-semibold', i > 0 && 'text-right')}
                >
                  {c}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {linhas.map((l, i) => (
              <TableRow key={`${l[0]}-${i}`}>
                {l.map((v, j) => (
                  <TableCell key={j} className={cn('px-3', j > 0 && 'text-right tabular-nums')}>
                    {v}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </details>
  );
}
