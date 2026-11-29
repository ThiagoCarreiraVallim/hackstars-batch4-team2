import type { ReactNode } from 'react';
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from './components/ui/table';
import { cn } from './lib/utils';

export interface Coluna<T> {
  chave: string;
  titulo: ReactNode;
  render: (linha: T) => ReactNode;
  alinhar?: 'esquerda' | 'direita';
  className?: string;
}

export interface DataTableProps<T> {
  colunas: Coluna<T>[];
  linhas: T[];
  chaveLinha: (linha: T) => string;
  /** Legenda acessível da tabela (pode ficar visualmente escondida). */
  legenda: string;
  legendaVisivel?: boolean;
  vazio?: ReactNode;
  className?: string;
}

/**
 * Tabela simples e acessível montada com o `Table` do shadcn (cabeçalho com `scope="col"`,
 * legenda obrigatória). Para ordenar/paginar no cliente, monte com `Table*` direto.
 */
export function DataTable<T>({
  colunas,
  linhas,
  chaveLinha,
  legenda,
  legendaVisivel = false,
  vazio = 'Nenhum registro.',
  className,
}: DataTableProps<T>) {
  return (
    <div className={cn('overflow-hidden rounded-lg border', className)}>
      <Table>
        <TableCaption
          className={cn(
            'caption-top text-left',
            legendaVisivel ? 'mt-0 mb-2 px-3 pt-3 font-semibold text-ink' : 'sr-only',
          )}
        >
          {legenda}
        </TableCaption>
        <TableHeader className="bg-muted">
          <TableRow>
            {colunas.map((c) => (
              <TableHead
                key={c.chave}
                scope="col"
                className={cn(
                  'px-3 font-semibold text-muted-foreground',
                  c.alinhar === 'direita' ? 'text-right' : 'text-left',
                )}
              >
                {c.titulo}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {linhas.length === 0 ? (
            <TableRow>
              <TableCell
                colSpan={colunas.length}
                className="px-3 py-6 text-center text-muted-foreground"
              >
                {vazio}
              </TableCell>
            </TableRow>
          ) : (
            linhas.map((linha) => (
              <TableRow key={chaveLinha(linha)}>
                {colunas.map((c) => (
                  <TableCell
                    key={c.chave}
                    className={cn(
                      'px-3 py-2.5 whitespace-normal',
                      c.alinhar === 'direita' && 'text-right tabular-nums',
                      c.className,
                    )}
                  >
                    {c.render(linha)}
                  </TableCell>
                ))}
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </div>
  );
}
