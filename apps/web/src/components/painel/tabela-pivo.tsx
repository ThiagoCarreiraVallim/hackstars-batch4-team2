import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EstadoVazio,
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
  type LinkComponent,
} from '@frota/ui';
import type { Pivo } from '@/lib/painel/agregar';

/**
 * Tabela pivô (top 25) com linha e coluna de total. Rótulos de linha e de coluna podem ser
 * links (drill por local e por mês).
 */
export function TabelaPivo({
  titulo,
  descricao,
  pivo,
  formatar,
  hrefLinha,
  hrefColuna,
  Link,
}: {
  titulo: string;
  descricao?: string;
  pivo: Pivo;
  formatar: (v: number) => string;
  hrefLinha?: (chave: string) => string | null;
  hrefColuna?: (chave: string) => string | null;
  Link: LinkComponent;
}) {
  const link = (href: string | null | undefined, texto: string) =>
    href ? (
      <Link href={href} className="underline-offset-4 hover:underline">
        {texto}
      </Link>
    ) : (
      texto
    );
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base font-semibold text-ink">
          <h2>{titulo}</h2>
        </CardTitle>
        <CardDescription>
          {descricao}
          {pivo.totalColunas > pivo.colunas.length &&
            ` · Mostrando ${pivo.colunas.length} de ${pivo.totalColunas} colunas`}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {pivo.linhas.length === 0 ? (
          <EstadoVazio titulo="Sem dados no período escolhido." className="py-6" />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Local</TableHead>
                {pivo.colunas.map((c) => (
                  <TableHead key={c.chave} className="text-right">
                    {link(hrefColuna?.(c.chave), c.rotulo)}
                  </TableHead>
                ))}
                <TableHead className="text-right">Total</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pivo.linhas.map((l) => (
                <TableRow key={l.chave}>
                  <TableCell className="font-medium">
                    {link(hrefLinha?.(l.chave), l.rotulo)}
                  </TableCell>
                  {pivo.colunas.map((c) => (
                    <TableCell key={c.chave} className="text-right tabular-nums">
                      {formatar(l.valores[c.chave] ?? 0)}
                    </TableCell>
                  ))}
                  <TableCell className="text-right font-semibold tabular-nums">
                    {formatar(l.total)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
            <TableFooter>
              <TableRow>
                <TableCell>Total</TableCell>
                {pivo.colunas.map((c) => (
                  <TableCell key={c.chave} className="text-right tabular-nums">
                    {formatar(pivo.totalPorColuna[c.chave] ?? 0)}
                  </TableCell>
                ))}
                <TableCell className="text-right tabular-nums">{formatar(pivo.total)}</TableCell>
              </TableRow>
            </TableFooter>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
